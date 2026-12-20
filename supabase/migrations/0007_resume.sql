begin;
-- Reuse current_screen as the workflow step. Zero still denotes the seed.
alter table public.profiles add column if not exists active_project_id uuid;
alter table public.projects
  add column if not exists engineering_declaration_version text default 'legacy-v1',
  add column if not exists tasks_state jsonb default '{}',
  add column if not exists generation_status text default 'idle'
    check (generation_status in ('idle','generating','failed','succeeded')),
  add column if not exists generation_action text,
  add column if not exists generation_started_at timestamptz,
  add column if not exists last_error text,
  add column if not exists state_version bigint default 0;

-- Commit output and cursor together. A late result cannot win after a retry.
create or replace function public.m7_finish(p_project uuid, p_version bigint, p_result jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  r public.projects%rowtype;
  n integer;
  stage text;
  work jsonb;
  token uuid;
begin
  select * into r from public.projects where id=p_project and user_id=auth.uid()
    and state_version=p_version and generation_status='generating' for update;
  if not found then return false; end if;
  n := r.current_milestone;
  work := coalesce(r.tasks_state,'{}');
  if r.generation_action in ('seed','first') then
    n := case when r.generation_action='seed' then 0 else 1 end;
    if n=1 and exists(select 1 from public.tasks where project_id=p_project
        and user_id=auth.uid() and milestone=1) then return false; end if;
    insert into public.prompts(project_id,user_id,milestone,content,architecture_summary)
      values(p_project,auth.uid(),n,p_result->>'content',p_result->>'summary')
      on conflict(project_id,milestone) do update set content=excluded.content,
        architecture_summary=excluded.architecture_summary;
    stage := case when n=0 then 'seed' else 'milestone' end;
  elsif r.generation_action='extract' then
    if exists(select 1 from public.tasks where project_id=p_project and milestone=n
        and user_id=auth.uid() and completed) or work->(n::text)->>'verifiedAt' is not null
        then return false; end if;
    token := public.m6_extract(p_project,n,p_result->>'answer',
      array(select jsonb_array_elements_text(p_result->'items')),p_result->>'previous');
    if token is null then return false; end if;
    -- Manual entries and notes survive re-extraction. Discard old task indices.
    work := jsonb_set(work,array[n::text],coalesce(work->(n::text),'{}') - 'draft' - 'checked');
    stage := 'tasks';
  elsif r.generation_action='advance' then
    if exists(select 1 from public.prompts where project_id=p_project
        and user_id=auth.uid() and milestone=n+1) then return false; end if;
    if not public.m6_advance(p_project,n,(p_result->>'revision')::uuid,
        p_result->>'previous',p_result->>'content',p_result->>'summary') then return false; end if;
    n := n+1;
    stage := 'milestone';
  else return false;
  end if;
  update public.projects set current_milestone=n,current_screen=stage,tasks_state=work,
    generation_status='succeeded',generation_action=null,generation_started_at=null,last_error=null,
    state_version=p_version+1,updated_at=now() where id=p_project and user_id=auth.uid();
  return true;
end $$;
revoke execute on function public.m7_finish(uuid,bigint,jsonb) from public,anon;
grant execute on function public.m7_finish(uuid,bigint,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
