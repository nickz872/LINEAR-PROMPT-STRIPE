begin;
create table public.codex_responses (
  project_id uuid not null,
  user_id uuid not null,
  milestone integer not null check (milestone between 1 and 9),
  content text not null check (char_length(content) between 1 and 30000),
  revision uuid not null default gen_random_uuid(),
  primary key(project_id,milestone),
  foreign key(project_id,user_id) references public.projects(id,user_id) on delete cascade,
  foreign key(project_id,milestone) references public.prompts(project_id,milestone) on delete cascade
);
create table public.tasks (
  project_id uuid not null,
  user_id uuid not null,
  milestone integer not null,
  items text[] not null,
  completed boolean not null default false,
  primary key(project_id,milestone),
  foreign key(project_id,user_id) references public.projects(id,user_id) on delete cascade,
  foreign key(project_id,milestone) references public.codex_responses(project_id,milestone) on delete cascade
);
alter table public.codex_responses enable row level security;
alter table public.tasks enable row level security;
revoke all on public.codex_responses,public.tasks from public,anon,authenticated;
grant select,insert,update on public.codex_responses,public.tasks to authenticated;
create policy own_responses on public.codex_responses for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy own_tasks on public.tasks for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

-- Replace both rows atomically. A fresh revision invalidates an older checklist.
create function public.m6_extract(p_project uuid,p_step int,p_answer text,p_items text[],p_previous text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare token uuid;
begin
  perform 1 from public.prompts where project_id=p_project and user_id=auth.uid()
    and milestone=p_step and content=p_previous for update;
  if not found then return null; end if;
  insert into public.codex_responses(project_id,user_id,milestone,content)
    values(p_project,auth.uid(),p_step,p_answer)
    on conflict(project_id,milestone) do update set content=excluded.content,revision=excluded.revision
    returning revision into token;
  insert into public.tasks(project_id,user_id,milestone,items)
    values(p_project,auth.uid(),p_step,p_items)
    on conflict(project_id,milestone) do update set items=excluded.items,completed=false;
  return token;
end $$;

create function public.m6_advance(p_project uuid,p_step int,p_revision uuid,p_previous text,p_content text,p_summary text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_step not between 1 and 9 then return false; end if;
  perform 1 from public.prompts where project_id=p_project and user_id=auth.uid()
    and milestone=p_step and content=p_previous for update;
  if not found then return false; end if;
  perform 1 from public.codex_responses where project_id=p_project and user_id=auth.uid()
    and milestone=p_step and revision=p_revision for update;
  if not found then return false; end if;
  update public.tasks set completed=true where project_id=p_project and user_id=auth.uid()
    and milestone=p_step and not completed;
  if not found then return false; end if;
  insert into public.prompts(project_id,user_id,milestone,content,architecture_summary)
    values(p_project,auth.uid(),p_step+1,p_content,p_summary)
    on conflict(project_id,milestone) do update set content=excluded.content,
      architecture_summary=excluded.architecture_summary;
  return true;
end $$;
revoke execute on function public.m6_extract(uuid,int,text,text[],text),public.m6_advance(uuid,int,uuid,text,text,text) from public,anon;
grant execute on function public.m6_extract(uuid,int,text,text[],text),public.m6_advance(uuid,int,uuid,text,text,text) to authenticated;
commit;
