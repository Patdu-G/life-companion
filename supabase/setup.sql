-- Life companion database. Paste all of it into the Supabase SQL Editor and press Run.
-- Running it again is safe: it never deletes anything.
--
-- Every row belongs to one person, and the policy at the bottom lets people reach only their own.
-- Ids and updated_at come from the device, because entries can be made without internet.

create table if not exists public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  day date,
  done_on date,
  goal_id uuid,
  sort_order integer,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.plans (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  day date not null,
  start_time text not null,
  end_time text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  class_times jsonb not null default '[]',
  first_day date not null,
  last_day date,
  skipped jsonb not null default '[]',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.deadlines (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  subject_id uuid,
  day date not null,
  done_on date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  title text not null,
  text text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  mood smallint check (mood between 1 and 5),
  text text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  finish_by date,
  done_on date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- One row per person: theme, light or dark, tabs, the answer to "Are you studying?", and what to call them.
create table if not exists public.preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme text not null,
  mode text not null,
  tabs jsonb not null,
  studying boolean,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

alter table public.preferences add column if not exists name text not null default '';

-- Added after the first version: tasks and plans that repeat.
alter table public.tasks add column if not exists repeat_rule jsonb;
alter table public.plans add column if not exists repeat_rule jsonb;
alter table public.plans add column if not exists skipped jsonb;

-- When two devices change the same thing, the newest change wins, even if the older one arrives last.
-- synced_at is the server's own time. Devices use it to ask for what changed since they last looked.
create or replace function public.keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- A device with its clock set ahead can't block later changes.
  new.updated_at := least(new.updated_at, now());
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    new := old;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare name text;
begin
  foreach name in array array['tasks', 'plans', 'subjects', 'deadlines', 'notes', 'entries', 'goals', 'preferences'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('drop policy if exists "Only your own" on public.%I', name);
    execute format('create policy "Only your own" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', name);
    -- Signed-out visitors get nothing. Signed-in people can't erase rows, because deleting only sets deleted_at.
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, insert, update on public.%I to authenticated', name);
    execute format('create or replace trigger keep_newest before insert or update on public.%I for each row execute function public.keep_newest()', name);
    execute format('create index if not exists %I on public.%I (user_id, synced_at)', name || '_changes', name);
  end loop;
end $$;
