begin;
-- PostgreSQL 17 provides gen_random_uuid() natively.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, created_at timestamptz default now()
);
alter table public.profiles add column if not exists email text;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  current_milestone integer not null default 0,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table public.projects
  add column if not exists title text not null,
  add column if not exists blueprint text not null,
  add column if not exists current_screen text not null default 'seed';

create table if not exists public.prompts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz default now()
);
alter table public.prompts
  add column if not exists user_id uuid not null references auth.users(id) on delete cascade,
  add column if not exists milestone integer not null,
  add column if not exists content text not null,
  add column if not exists architecture_summary text;

-- Keep the original required fields populated on the provisioned Stripe database.
create or replace function public.m3_legacy_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then
    new.name := new.title;
  else
    new.body := new.content;
    if new.kind is null then
      if new.milestone = 0 then new.kind := 'contract';
      else new.kind := 'milestone'; end if;
    end if;
  end if;
  return new;
end $$;

do $$
begin
  if exists (select from information_schema.columns where table_schema='public' and table_name='projects' and column_name='name') then
    create or replace trigger m3_project_fields before insert or update of title on public.projects
      for each row execute function public.m3_legacy_fields();
  end if;
  if exists (select from information_schema.columns where table_schema='public' and table_name='prompts' and column_name='body') then
    create or replace trigger m3_prompt_fields before insert or update of content on public.prompts
      for each row execute function public.m3_legacy_fields();
  end if;
  if not exists (select from pg_constraint where conrelid='public.projects'::regclass and conname='m3_project_limits') then
    alter table public.projects add constraint m3_project_limits check (
      char_length(title) between 1 and 120 and title ~ '[^[:space:]]'
      and char_length(blueprint) between 1 and 20000 and blueprint ~ '[^[:space:]]'
      and current_milestone between 0 and 10
      and current_screen in ('seed','milestone','paste','tasks','complete')
    ), add constraint m3_owner_pair unique(id,user_id);
    alter table public.prompts add constraint m3_prompt_range check (milestone between 0 and 10),
      add constraint m3_one_prompt unique(project_id,milestone),
      add constraint m3_prompt_owner foreign key(project_id,user_id)
        references public.projects(id,user_id) on delete cascade;
  end if;
end $$;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.prompts enable row level security;
revoke all on public.profiles, public.projects, public.prompts from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.projects, public.prompts to authenticated;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy if exists "own projects" on public.projects;
create policy "own projects" on public.projects for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own prompts" on public.prompts;
create policy "own prompts" on public.prompts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.m3_profile_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,email) values (new.id,new.email)
    on conflict (id) do update set email=excluded.email;
  return new;
end $$;
revoke execute on function public.m3_profile_email() from public, anon, authenticated;
-- Runs after on_auth_user_created, preserving the existing display_name.
create or replace trigger z_m3_profile_email after insert on auth.users
  for each row execute function public.m3_profile_email();
insert into public.profiles(id,email) select id,email from auth.users
  on conflict (id) do update set email=excluded.email where public.profiles.email is null;
commit;
