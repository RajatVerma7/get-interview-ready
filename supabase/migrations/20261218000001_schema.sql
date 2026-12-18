-- =====================================================================
-- DSA Prep Tracker — core schema
-- Catalog tables (topics, problems) are separate from per-user progress.
-- Every per-user table is protected by Row Level Security.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- users (profile + preferences; 1:1 with auth.users)
-- ---------------------------------------------------------------------
create table public.users (
  id                 uuid primary key references auth.users (id) on delete cascade,
  email              text,
  display_name       text,
  daily_target       integer not null default 4 check (daily_target between 1 and 30),
  daily_minutes_goal integer not null default 150 check (daily_minutes_goal between 15 and 720),
  start_date         date not null default current_date,
  target_date        date,
  preferred_language text not null default 'Java',
  theme              text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  show_starter       boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create trigger users_updated_at before update on public.users
  for each row execute function public.set_updated_at();

-- Create the profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, display_name, target_date)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    current_date + 90
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- topics (the 10 topic-wise sheets) — shared catalog
-- ---------------------------------------------------------------------
create table public.topics (
  id               text primary key,             -- slug, e.g. 'arrays-strings'
  name             text not null,
  description      text not null default '',
  objectives       text[] not null default '{}',
  related_concepts text[] not null default '{}',
  revision_notes   text not null default '',
  sort_order       integer not null default 0
);

-- ---------------------------------------------------------------------
-- problems — catalog. owner_id NULL = shared catalog (starter set);
-- owner_id = a user = problems that user imported or added.
-- ---------------------------------------------------------------------
create table public.problems (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid references auth.users (id) on delete cascade,
  title            text not null check (length(trim(title)) > 0),
  lc_title         text,
  gfg_title        text,
  topic_id         text not null references public.topics (id),
  subtopic         text not null default '',
  difficulty       text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  source           text not null check (source in ('LeetCode', 'GeeksforGeeks', 'Both')),
  priority         text not null default 'Core' check (priority in ('Core', 'Advanced', 'Specialist')),
  week             integer check (week between 1 and 12),
  leetcode_url     text,
  gfg_url          text,
  lc_url_is_search boolean not null default false,
  gfg_url_is_search boolean not null default false,
  dataset          text not null default 'custom' check (dataset in ('starter', 'gfg_google', 'workbook', 'custom')),
  lists            text[] not null default '{}',  -- curated lists this problem appears in, e.g. 'gfg-google-sde'
  normalized_key   text not null,               -- for duplicate detection
  import_batch_id  uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index problems_topic_idx on public.problems (topic_id);
create index problems_owner_idx on public.problems (owner_id);
create index problems_week_idx on public.problems (week);
-- One catalog entry per normalized key, per owner (NULL owner = shared).
create unique index problems_owner_key_uniq
  on public.problems (coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid), normalized_key);

create trigger problems_updated_at before update on public.problems
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Design-track catalog: tracks → learning_modules → learning_items
-- (LLD, HLD, System Design, Distributed Systems, Backend, Design Patterns).
-- Rich lesson bodies live in the app's content files; the DB holds the
-- catalog rows that progress, revisions and plans point at.
-- ---------------------------------------------------------------------
create table public.tracks (
  id          text primary key,              -- 'lld', 'hld', 'system-design', ...
  name        text not null,
  description text not null default '',
  sort_order  integer not null default 0
);

create table public.learning_modules (
  id          text primary key,              -- e.g. 'lld-oop'
  track_id    text not null references public.tracks (id) on delete cascade,
  name        text not null,
  description text not null default '',
  sort_order  integer not null default 0
);

create index modules_track_idx on public.learning_modules (track_id);

create table public.learning_items (
  id          text primary key,              -- e.g. 'lld-oop-solid'
  track_id    text not null references public.tracks (id) on delete cascade,
  module_id   text not null references public.learning_modules (id) on delete cascade,
  kind        text not null check (kind in ('lesson', 'exercise', 'design_problem', 'resource')),
  title       text not null,
  difficulty  text not null default 'Beginner' check (difficulty in ('Beginner', 'Intermediate', 'Advanced')),
  week        integer check (week between 1 and 12),
  sort_order  integer not null default 0
);

create index items_track_idx on public.learning_items (track_id);
create index items_module_idx on public.learning_items (module_id);

-- ---------------------------------------------------------------------
-- user_item_progress (design-track progress, one row per user per item)
-- ---------------------------------------------------------------------
create table public.user_item_progress (
  user_id            uuid not null references auth.users (id) on delete cascade,
  item_id            text not null references public.learning_items (id) on delete cascade,
  status             text not null default 'not_started'
                     check (status in ('not_started', 'learning', 'practising', 'completed', 'needs_revision', 'mastered')),
  started_at         timestamptz,
  completed_at       timestamptz,
  time_spent_minutes integer not null default 0 check (time_spent_minutes >= 0),
  attempts           integer not null default 0 check (attempts >= 0),
  confidence         integer check (confidence between 1 and 5),
  notes              text not null default '',
  solution           text not null default '',   -- implementation notes / Java code
  workspace          jsonb not null default '{}'::jsonb, -- step answers + diagram
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (user_id, item_id)
);

create index uip_user_status_idx on public.user_item_progress (user_id, status);

create trigger uip_updated_at before update on public.user_item_progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- user_problem_progress
-- ---------------------------------------------------------------------
create table public.user_problem_progress (
  user_id            uuid not null references auth.users (id) on delete cascade,
  problem_id         uuid not null references public.problems (id) on delete cascade,
  status             text not null default 'not_started'
                     check (status in ('not_started', 'attempted', 'solved', 'mastered')),
  attempts           integer not null default 0 check (attempts >= 0),
  time_taken_minutes integer check (time_taken_minutes >= 0),
  time_complexity    text,
  space_complexity   text,
  needs_practice     boolean not null default false,
  first_attempted_at timestamptz,
  solved_at          timestamptz,
  mastered_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (user_id, problem_id)
);

create index upp_user_status_idx on public.user_problem_progress (user_id, status);

create trigger upp_updated_at before update on public.user_problem_progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- problem_revisions (spaced repetition)
-- ---------------------------------------------------------------------
create table public.problem_revisions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  -- exactly one of problem_id (DSA) / item_id (design tracks)
  problem_id      uuid references public.problems (id) on delete cascade,
  item_id         text references public.learning_items (id) on delete cascade,
  revision_number integer not null check (revision_number between 1 and 20),
  kind            text not null default 'scheduled' check (kind in ('scheduled', 'revisit')),
  due_date        date not null,
  outcome         text not null default 'pending'
                  check (outcome in ('pending', 'passed', 'failed', 'skipped')),
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  constraint revisions_one_target check ((problem_id is null) <> (item_id is null))
);

create index revisions_user_due_idx on public.problem_revisions (user_id, outcome, due_date);
create index revisions_problem_idx on public.problem_revisions (user_id, problem_id);
create index revisions_item_idx on public.problem_revisions (user_id, item_id);

-- ---------------------------------------------------------------------
-- problem_notes (journal / knowledge base, Markdown)
-- ---------------------------------------------------------------------
create table public.problem_notes (
  user_id          uuid not null references auth.users (id) on delete cascade,
  problem_id       uuid not null references public.problems (id) on delete cascade,
  personal_notes   text not null default '',
  initial_approach text not null default '',
  brute_force      text not null default '',
  optimized        text not null default '',
  key_observation  text not null default '',
  mistakes         text not null default '',
  edge_cases       text not null default '',
  learnings        text not null default '',
  solution_code    text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (user_id, problem_id)
);

create trigger notes_updated_at before update on public.problem_notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- bookmarks
-- ---------------------------------------------------------------------
create table public.bookmarks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  problem_id uuid references public.problems (id) on delete cascade,
  item_id    text references public.learning_items (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint bookmarks_one_target check ((problem_id is null) <> (item_id is null))
);

create unique index bookmarks_problem_uniq on public.bookmarks (user_id, problem_id) where problem_id is not null;
create unique index bookmarks_item_uniq on public.bookmarks (user_id, item_id) where item_id is not null;

-- ---------------------------------------------------------------------
-- weak_topics
-- ---------------------------------------------------------------------
create table public.weak_topics (
  user_id    uuid not null references auth.users (id) on delete cascade,
  topic_id   text not null references public.topics (id) on delete cascade,
  note       text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);

-- ---------------------------------------------------------------------
-- study_plans / study_plan_weeks / study_plan_tasks (90-day roadmap)
-- ---------------------------------------------------------------------
create table public.study_plans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null default '90-Day Google SDE2 Plan',
  start_date date not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index study_plans_one_active
  on public.study_plans (user_id) where is_active;

create table public.study_plan_weeks (
  plan_id      uuid not null references public.study_plans (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  track        text not null default 'dsa' check (track in ('dsa', 'design')),
  week_number  integer not null check (week_number between 1 and 12),
  goals        text not null default '',
  completed_at timestamptz,
  primary key (plan_id, track, week_number)
);

create table public.study_plan_tasks (
  id             uuid primary key default gen_random_uuid(),
  plan_id        uuid not null references public.study_plans (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  track          text not null default 'dsa' check (track in ('dsa', 'design')),
  problem_id     uuid references public.problems (id) on delete cascade,
  item_id        text references public.learning_items (id) on delete cascade,
  week_number    integer not null check (week_number between 1 and 12),
  original_date  date not null,
  scheduled_date date not null,
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  constraint tasks_one_target check ((problem_id is null) <> (item_id is null)),
  constraint tasks_track_matches check ((track = 'dsa') = (problem_id is not null))
);

create unique index tasks_plan_problem_uniq on public.study_plan_tasks (plan_id, problem_id) where problem_id is not null;
create unique index tasks_plan_item_uniq on public.study_plan_tasks (plan_id, item_id) where item_id is not null;

create index tasks_user_date_idx on public.study_plan_tasks (user_id, scheduled_date);

-- ---------------------------------------------------------------------
-- daily_activity
-- ---------------------------------------------------------------------
create table public.daily_activity (
  user_id            uuid not null references auth.users (id) on delete cascade,
  activity_date      date not null,
  problems_attempted integer not null default 0 check (problems_attempted >= 0),
  problems_solved    integer not null default 0 check (problems_solved >= 0),
  revisions_done     integer not null default 0 check (revisions_done >= 0),
  minutes_studied    integer not null default 0 check (minutes_studied >= 0),
  items_completed    integer not null default 0 check (items_completed >= 0),
  design_minutes     integer not null default 0 check (design_minutes >= 0),
  log                text not null default '',   -- daily study log (Markdown)
  updated_at         timestamptz not null default now(),
  primary key (user_id, activity_date)
);

create trigger activity_updated_at before update on public.daily_activity
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- mock_interviews
-- ---------------------------------------------------------------------
create table public.mock_interviews (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  mode               text not null default 'dsa' check (mode in ('dsa', 'lld', 'hld')),
  item_id            text references public.learning_items (id) on delete set null,
  interview_date     date not null,
  company            text not null,
  problem_name       text not null,
  topic_id           text references public.topics (id),
  difficulty         text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  time_taken_minutes integer check (time_taken_minutes >= 0),
  result             text not null check (result in ('Strong Pass', 'Pass', 'Borderline', 'Fail')),
  feedback           text not null default '',
  areas_to_improve   text not null default '',
  duration_minutes   integer check (duration_minutes between 15 and 180),
  notes              text not null default '',      -- clarifications, trade-offs, bottlenecks
  diagram            jsonb,                          -- canvas snapshot
  checklist          jsonb not null default '{}'::jsonb, -- self-evaluation answers
  self_score         integer check (self_score between 1 and 5),
  created_at         timestamptz not null default now()
);

create index mocks_user_date_idx on public.mock_interviews (user_id, interview_date);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.users                 enable row level security;
alter table public.topics                enable row level security;
alter table public.tracks                enable row level security;
alter table public.learning_modules      enable row level security;
alter table public.learning_items        enable row level security;
alter table public.user_item_progress    enable row level security;
alter table public.problems              enable row level security;
alter table public.user_problem_progress enable row level security;
alter table public.problem_revisions     enable row level security;
alter table public.problem_notes         enable row level security;
alter table public.bookmarks             enable row level security;
alter table public.weak_topics           enable row level security;
alter table public.study_plans           enable row level security;
alter table public.study_plan_weeks      enable row level security;
alter table public.study_plan_tasks      enable row level security;
alter table public.daily_activity        enable row level security;
alter table public.mock_interviews       enable row level security;

-- users: only your own profile
create policy "users_select_own" on public.users for select to authenticated using (id = auth.uid());
create policy "users_update_own" on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "users_insert_own" on public.users for insert to authenticated with check (id = auth.uid());

-- topics: readable by any signed-in user; writes only via migrations
create policy "topics_read" on public.topics for select to authenticated using (true);
create policy "tracks_read" on public.tracks for select to authenticated using (true);
create policy "modules_read" on public.learning_modules for select to authenticated using (true);
create policy "items_read" on public.learning_items for select to authenticated using (true);

-- problems: shared catalog + your own imported/custom problems
create policy "problems_read" on public.problems for select to authenticated
  using (owner_id is null or owner_id = auth.uid());
create policy "problems_insert_own" on public.problems for insert to authenticated
  with check (owner_id = auth.uid());
create policy "problems_update_own" on public.problems for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "problems_delete_own" on public.problems for delete to authenticated
  using (owner_id = auth.uid());

-- Generic "own rows" policies for every per-user table
do $$
declare
  t text;
  chk text;
begin
  foreach t in array array[
    'user_problem_progress', 'problem_revisions', 'problem_notes', 'bookmarks', 'user_item_progress',
    'weak_topics', 'study_plans', 'study_plan_weeks', 'study_plan_tasks',
    'daily_activity', 'mock_interviews'
  ]
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_select_own', t);
    chk := 'user_id = auth.uid()';
    if t in ('user_problem_progress', 'problem_notes') then
      -- rows may only point at problems the caller can see (shared catalog or their own)
      chk := chk || ' and exists (select 1 from public.problems p where p.id = problem_id)';
    elsif t in ('problem_revisions', 'bookmarks', 'study_plan_tasks') then
      chk := chk || ' and (problem_id is null or exists (select 1 from public.problems p where p.id = problem_id))';
    end if;
    if t in ('study_plan_weeks', 'study_plan_tasks') then
      -- rows may only point at the caller's own plan
      chk := chk || ' and exists (select 1 from public.study_plans sp where sp.id = plan_id)';
    end if;
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', t || '_insert_own', t, chk);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (%s)', t || '_update_own', t, chk);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', t || '_delete_own', t);
  end loop;
end;
$$;

-- =====================================================================
-- Atomic daily-activity increment (avoids read-modify-write races)
-- =====================================================================
create or replace function public.bump_activity(
  p_date date,
  p_attempted integer default 0,
  p_solved integer default 0,
  p_revisions integer default 0,
  p_minutes integer default 0,
  p_items integer default 0,
  p_design_minutes integer default 0
)
returns public.daily_activity
language plpgsql
security invoker
set search_path = public
as $$
declare
  result public.daily_activity;
begin
  insert into public.daily_activity as d
    (user_id, activity_date, problems_attempted, problems_solved, revisions_done, minutes_studied, items_completed, design_minutes)
  values
    (auth.uid(), p_date, greatest(p_attempted, 0), greatest(p_solved, 0), greatest(p_revisions, 0), greatest(p_minutes, 0),
     greatest(p_items, 0), greatest(p_design_minutes, 0))
  on conflict (user_id, activity_date) do update set
    problems_attempted = greatest(d.problems_attempted + p_attempted, 0),
    problems_solved    = greatest(d.problems_solved + p_solved, 0),
    revisions_done     = greatest(d.revisions_done + p_revisions, 0),
    minutes_studied    = greatest(d.minutes_studied + p_minutes, 0),
    items_completed    = greatest(d.items_completed + p_items, 0),
    design_minutes     = greatest(d.design_minutes + p_design_minutes, 0)
  returning * into result;
  return result;
end;
$$;

grant execute on function public.bump_activity(date, integer, integer, integer, integer, integer, integer) to authenticated;

-- =====================================================================
-- Reset all of the caller's progress (keeps the catalog and profile)
-- =====================================================================
create or replace function public.reset_my_progress()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.user_problem_progress where user_id = auth.uid();
  delete from public.user_item_progress    where user_id = auth.uid();
  delete from public.problem_revisions     where user_id = auth.uid();
  delete from public.problem_notes         where user_id = auth.uid();
  delete from public.bookmarks             where user_id = auth.uid();
  delete from public.weak_topics           where user_id = auth.uid();
  delete from public.study_plans           where user_id = auth.uid();
  delete from public.daily_activity        where user_id = auth.uid();
  delete from public.mock_interviews       where user_id = auth.uid();
end;
$$;

grant execute on function public.reset_my_progress() to authenticated;

-- =====================================================================
-- Grants (Supabase grants these by default; explicit for clarity)
-- =====================================================================
grant usage on schema public to authenticated;
grant select on public.topics, public.tracks, public.learning_modules, public.learning_items to authenticated;
grant select, insert, update, delete on
  public.users, public.problems, public.user_problem_progress, public.problem_revisions,
  public.problem_notes, public.bookmarks, public.weak_topics, public.study_plans,
  public.study_plan_weeks, public.study_plan_tasks, public.daily_activity, public.mock_interviews,
  public.user_item_progress
  to authenticated;
revoke all on public.users, public.problems, public.user_problem_progress, public.problem_revisions,
  public.problem_notes, public.bookmarks, public.weak_topics, public.study_plans,
  public.study_plan_weeks, public.study_plan_tasks, public.daily_activity, public.mock_interviews,
  public.topics, public.tracks, public.learning_modules, public.learning_items, public.user_item_progress from anon;

-- RPCs are for signed-in users only; trigger helper gets a fixed search_path.
revoke execute on function public.bump_activity(date, integer, integer, integer, integer, integer, integer) from public, anon;
revoke execute on function public.reset_my_progress() from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
alter function public.set_updated_at() set search_path = public;
