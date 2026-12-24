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

-- People to remember. birthday and the days in dates are 'MM-DD', because no birth year is asked.
-- reply_since says since when someone has been waiting for an answer.
create table if not exists public.people (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  birthday text check (birthday ~ '^\d\d-\d\d$'),
  dates jsonb not null default '[]',
  reply_since date,
  reply_note text not null default '',
  replied_on date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- Health: each glass count, night, meal and workout is a row. amount is glasses or minutes.
create table if not exists public.health (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('water', 'sleep', 'meal', 'workout')),
  day date not null,
  title text not null default '',
  part text not null default '',
  amount integer check (amount >= 0),
  start_time text,
  end_time text,
  note text not null default '',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- Money in and spending, in whole centavos.
create table if not exists public.ledger (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  amount bigint not null check (amount > 0),
  category text not null,
  note text not null default '',
  day date not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- Added later: which savings goal or bill an entry is for.
alter table public.ledger add column if not exists for_id uuid;

-- Bills to pay, things to save up for, and the most to spend on a category each month.
create table if not exists public.bills (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  amount bigint not null check (amount > 0),
  day date not null,
  repeat_rule jsonb,
  done_on date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.savings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  target bigint not null check (target > 0),
  finish_by date,
  done_on date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

create table if not exists public.limits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null,
  amount bigint not null check (amount > 0),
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
-- Parts of the app this person doesn't use. Nothing is reminded about them either.
alter table public.preferences add column if not exists hidden jsonb not null default '[]';
-- Goals for water, sleep and workouts. Someone without goals has none in here.
alter table public.preferences add column if not exists health_goals jsonb not null default '{}';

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
  foreach name in array array['tasks', 'plans', 'subjects', 'deadlines', 'notes', 'entries', 'goals', 'people', 'health', 'ledger', 'bills', 'savings', 'limits', 'preferences'] loop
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

-- The family group and what it shares. Everything above stays private to each person.
-- Each person is in one family at most. The one who joined first looks after the code.
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  code_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  joined_at timestamptz not null default clock_timestamp()
);
create index if not exists members_family on public.members (family_id, joined_at);

-- Codes someone tried, so nobody can keep guessing.
create table if not exists public.join_tries (
  user_id uuid not null references auth.users (id) on delete cascade,
  tried_at timestamptz not null default clock_timestamp()
);
create index if not exists join_tries_user on public.join_tries (user_id, tried_at);

-- Shared items. list says which list one is on. on_list is false for things bought before, kept for adding again.
create table if not exists public.items (
  id uuid primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  list text not null check (char_length(list) <= 100),
  title text not null check (char_length(title) <= 200),
  amount text not null default '' check (char_length(amount) <= 100),
  on_list boolean not null default true,
  added_by uuid,
  ticked_by uuid,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);
-- Added later, for things to buy.
alter table public.items add column if not exists price text check (char_length(price) <= 100);
alter table public.items add column if not exists link text check (char_length(link) <= 2000);

-- Lists the family names itself. Their items have the list's id in items.list.
create table if not exists public.lists (
  id uuid primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) <= 100),
  added_by uuid,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- Chores for the house. for_id is whose chore it is, or null when anyone can do it.
create table if not exists public.chores (
  id uuid primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  day date not null,
  repeat_rule jsonb,
  for_id uuid,
  added_by uuid,
  done_on date,
  done_by uuid,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- Bills for the house. done_by is who paid.
create table if not exists public.housebills (
  id uuid primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  amount bigint not null check (amount > 0),
  day date not null,
  repeat_rule jsonb,
  done_on date,
  done_by uuid,
  added_by uuid,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- security definer lets these look past the table rules, so each one checks who is asking.
create or replace function public.my_family() returns uuid
language sql stable security definer set search_path = '' as $$
  select family_id from public.members where user_id = (select auth.uid())
$$;

create or replace function public.looks_after_family() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select user_id from public.members where family_id = public.my_family() order by joined_at, user_id limit 1) = (select auth.uid()), false)
$$;

create or replace function public.start_family(my_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.my_family() is not null then return; end if;
  insert into public.families default values returning id into made;
  insert into public.members (user_id, family_id, name) values (auth.uid(), made, my_name);
end $$;

-- Eight letters and numbers, without the ones that look alike. A code works for 7 days.
create or replace function public.family_code(make_new boolean default false) returns table (code text, code_until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  random bytea := uuid_send(gen_random_uuid());
  made text := '';
  place int;
begin
  if not public.looks_after_family() then raise exception 'Only the person who looks after the family can see the code'; end if;
  foreach place in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
    made := made || substr(letters, get_byte(random, place) % 32 + 1, 1);
  end loop;
  update public.families f set code = made, code_until = now() + interval '7 days'
    where f.id = public.my_family() and (make_new or f.code is null or f.code_until < now());
  return query select f.code, f.code_until from public.families f where f.id = public.my_family();
end $$;

-- Says 'joined', 'wrong' (or expired), 'wait' after 10 wrong codes in an hour, or 'already'.
create or replace function public.join_family(family_code text, my_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare found uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.my_family() is not null then return 'already'; end if;
  -- One try at a time for each person, so many at once can't slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  delete from public.join_tries where user_id = auth.uid() and tried_at < now() - interval '1 hour';
  if (select count(*) from public.join_tries where user_id = auth.uid()) >= 10 then return 'wait'; end if;
  select f.id into found from public.families f
    where f.code = regexp_replace(upper(family_code), '[^A-Z0-9]', '', 'g') and f.code_until > now();
  if found is null then
    insert into public.join_tries (user_id) values (auth.uid());
    return 'wrong';
  end if;
  insert into public.members (user_id, family_id, name) values (auth.uid(), found, my_name);
  delete from public.join_tries where user_id = auth.uid();
  return 'joined';
end $$;

-- Leaves the family, or removes someone when the person who looks after it asks.
-- The old code stops working, so they can't come back with it. An empty family is deleted with its lists.
create or replace function public.leave_family(who uuid default auth.uid()) returns void
language plpgsql security definer set search_path = '' as $$
declare mine uuid := public.my_family();
begin
  if mine is null then return; end if;
  if who <> auth.uid() and not public.looks_after_family() then raise exception 'Only the person who looks after the family can remove someone'; end if;
  -- Locked so two people leaving at once can't both think the other one is still there.
  perform 1 from public.families where id = mine for update;
  delete from public.members where user_id = who and family_id = mine;
  update public.families set code = null, code_until = null where id = mine;
  delete from public.families f where f.id = mine and not exists (select 1 from public.members m where m.family_id = mine);
end $$;

alter table public.families enable row level security;
alter table public.join_tries enable row level security;
alter table public.members enable row level security;
revoke all on public.families, public.join_tries, public.members from anon, authenticated;
grant select, update (name) on public.members to authenticated;

drop policy if exists "See your family" on public.members;
create policy "See your family" on public.members for select to authenticated using (family_id = (select public.my_family()));
drop policy if exists "Change your own name" on public.members;
create policy "Change your own name" on public.members for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

do $$
declare name text;
begin
  foreach name in array array['items', 'chores', 'lists', 'housebills'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('drop policy if exists "Only your family" on public.%I', name);
    execute format('create policy "Only your family" on public.%I for all to authenticated using (family_id = (select public.my_family())) with check (family_id = (select public.my_family()))', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, insert, update on public.%I to authenticated', name);
    execute format('create or replace trigger keep_newest before insert or update on public.%I for each row execute function public.keep_newest()', name);
    execute format('create index if not exists %I on public.%I (family_id, synced_at)', name || '_changes', name);
  end loop;
end $$;

revoke all on function public.my_family(), public.looks_after_family(), public.start_family(text), public.family_code(boolean), public.join_family(text, text), public.leave_family(uuid) from public, anon;
grant execute on function public.my_family(), public.looks_after_family(), public.start_family(text), public.family_code(boolean), public.join_family(text, text), public.leave_family(uuid) to authenticated;

-- Reminders. Each person chooses when they get them. Times are 'HH:MM' where they are, and null means off.
create table if not exists public.reminders (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  timezone text not null,
  morning text check (morning ~ '^\d\d:\d\d$'),
  evening text check (evening ~ '^\d\d:\d\d$'),
  journal text check (journal ~ '^\d\d:\d\d$'),
  before_start integer check (before_start between 1 and 180)
);
-- Added later: a line in the evening one about health goals.
alter table public.reminders add column if not exists health boolean not null default false;

-- The devices that asked for notifications. Only addresses of real notification services are accepted,
-- because the server sends to whatever is in here.
create table if not exists public.pushes (
  endpoint text primary key check (endpoint ~ '^https://([a-z0-9-]+\.)*(google\.com|googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  test boolean not null default false,
  created_at timestamptz not null default now()
);

do $$
declare name text;
begin
  foreach name in array array['reminders', 'pushes'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('drop policy if exists "Only your own" on public.%I', name);
    execute format('create policy "Only your own" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', name);
  end loop;
end $$;

-- What was already sent, and the keys that sign notifications. Nobody can read these directly.
create table if not exists public.reminded (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  at timestamptz not null default now(),
  primary key (user_id, key)
);
create table if not exists public.push_keys (
  only_one boolean primary key default true check (only_one),
  public_key text not null,
  private_key jsonb not null
);
alter table public.reminded enable row level security;
alter table public.push_keys enable row level security;
revoke all on public.reminded, public.push_keys from anon, authenticated;

-- The public half of the keys, which a device needs to turn notifications on.
create or replace function public.reminder_key() returns text
language sql stable security definer set search_path = '' as $$ select public_key from public.push_keys $$;

-- Everything the reminder function needs, for people with at least one device. Journal words and amounts stay here.
create or replace function public.reminder_work() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  tests jsonb;
  first date := current_date - 9;
  last date := current_date + 5;
begin
  delete from public.reminded where at < now() - interval '4 days';
  with asked as (update public.pushes set test = false where test returning endpoint, p256dh, auth)
    select coalesce(jsonb_agg(to_jsonb(asked)), '[]') into tests from asked;
  return jsonb_build_object(
    'keys', (select jsonb_build_object('public', public_key, 'private', private_key) from public.push_keys),
    'tests', tests,
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.user_id, 'timezone', r.timezone, 'morning', r.morning, 'evening', r.evening, 'journal', case when h.hidden ? 'journal' then null else r.journal end, 'before', r.before_start,
      'devices', (select jsonb_agg(to_jsonb(d)) from (select endpoint, p256dh, auth from public.pushes where user_id = r.user_id order by created_at desc limit 10) d),
      'todo', (select coalesce(jsonb_agg(to_jsonb(t) order by t.day, t.title), '[]') from (
        select title, day from public.tasks where user_id = r.user_id and deleted_at is null and done_on is null and day between first and last
        union all
        select c.title, c.day from public.chores c join public.members m on m.family_id = c.family_id and m.user_id = r.user_id
          where c.for_id = r.user_id and c.deleted_at is null and c.done_on is null and c.day between first and last and not h.hidden ? 'home') t),
      'due', (select coalesce(jsonb_agg(to_jsonb(t) order by t.day, t.title), '[]') from (
        select d.title, d.day from public.deadlines d where d.user_id = r.user_id and d.deleted_at is null and d.done_on is null and d.day between first and last and not h.hidden ? 'school'
          and (d.subject_id is null or exists (select 1 from public.subjects s where s.id = d.subject_id and s.user_id = r.user_id and s.deleted_at is null))
        union all
        select title, day from public.bills where user_id = r.user_id and deleted_at is null and done_on is null and day between first and last and not h.hidden ? 'money'
        union all
        select b.title, b.day from public.housebills b join public.members m on m.family_id = b.family_id and m.user_id = r.user_id
          where b.deleted_at is null and b.done_on is null and b.day between first and last and not h.hidden ? 'home') t),
      'yearly', (select coalesce(jsonb_agg(to_jsonb(t) order by t.day, t.title), '[]') from (
        select title || '''s birthday' as title, birthday as day from public.people where user_id = r.user_id and deleted_at is null and birthday is not null and not h.hidden ? 'people'
        union all
        select (d.value->>'title') || ', ' || p.title, d.value->>'day' from public.people p, jsonb_array_elements(p.dates) d where p.user_id = r.user_id and p.deleted_at is null and not h.hidden ? 'people') t),
      -- Only for someone who asked, and only which days reached a goal. The numbers stay here.
      'health', case when r.health and not h.hidden ? 'health' then jsonb_build_object(
        'water', case when jsonb_typeof(h.goals->'water') = 'number' then (select coalesce(jsonb_agg(day), '[]') from (select day from public.health where user_id = r.user_id and deleted_at is null and kind = 'water' and day >= first group by day having sum(amount) >= (h.goals->>'water')::numeric) d) end,
        'sleep', case when jsonb_typeof(h.goals->'sleep') = 'number' then (select coalesce(jsonb_agg(distinct day), '[]') from public.health where user_id = r.user_id and deleted_at is null and kind = 'sleep' and day >= first and amount >= (h.goals->>'sleep')::numeric) end) end,
      'plans', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'day', day, 'start', start_time, 'repeat', repeat_rule, 'skipped', skipped)), '[]')
        from public.plans where user_id = r.user_id and deleted_at is null and day <= last and (day >= first or jsonb_typeof(repeat_rule) = 'object')),
      'subjects', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'firstDay', first_day, 'lastDay', last_day, 'skipped', skipped, 'classTimes', class_times)), '[]')
        from public.subjects where user_id = r.user_id and deleted_at is null and not h.hidden ? 'school' and first_day <= last and (last_day is null or last_day >= first)),
      'written', (select coalesce(jsonb_agg(day), '[]') from public.entries where user_id = r.user_id and deleted_at is null and day >= first and btrim(text) <> '')
    )), '[]') from public.reminders r
      cross join lateral (select coalesce(max(hidden::text), '[]')::jsonb as hidden, coalesce(max(health_goals::text), '{}')::jsonb as goals from public.preferences where user_id = r.user_id) h
      where exists (select 1 from public.pushes p where p.user_id = r.user_id)));
end $$;

-- Keeps the first keys ever made. New ones would silently turn off every device.
create or replace function public.reminder_start(new_keys jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_keys (public_key, private_key) values (new_keys->>'public', new_keys->'private') on conflict do nothing;
  return (select jsonb_build_object('public', public_key, 'private', private_key) from public.push_keys);
end $$;

-- True for the one run that gets to send a reminder. Undo lets the next run try again.
create or replace function public.reminder_claim(person uuid, reminder text, undo boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if undo then
    delete from public.reminded where user_id = person and key = reminder;
    return true;
  end if;
  insert into public.reminded (user_id, key) values (person, reminder) on conflict do nothing;
  return found;
end $$;

create or replace function public.reminder_gone(address text) returns void
language sql security definer set search_path = '' as $$ delete from public.pushes where endpoint = address $$;

-- Only the server's own key may use these. People only get the public half of the keys.
revoke all on function public.reminder_key(), public.reminder_work(), public.reminder_start(jsonb), public.reminder_claim(uuid, text, boolean), public.reminder_gone(text) from public, anon, authenticated;
grant execute on function public.reminder_key() to authenticated;
grant execute on function public.reminder_work(), public.reminder_start(jsonb), public.reminder_claim(uuid, text, boolean), public.reminder_gone(text) to service_role;
