-- Split: core schema.
-- Every user-owned row carries owner_id, and row-level security limits each user to their own rows.
-- The shared exercise library has owner_id = null and is read-only for users.

-- ---------- Profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  unit text not null default 'lb' check (unit in ('lb', 'kg')),
  created_at timestamptz not null default now()
);

-- Create a profile row whenever someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Exercises (shared library + each user's custom ones) ----------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade, -- null = shared library
  slug text,                                                    -- stable key for library rows
  name text not null check (length(name) between 1 and 80),
  hint text not null default '',
  muscles text not null default '',
  equipment text not null default '',
  steps text[] not null default '{}',
  tip text not null default '',
  created_at timestamptz not null default now(),
  constraint library_rows_have_slug check (owner_id is not null or slug is not null)
);
create unique index exercises_library_slug on public.exercises (slug) where owner_id is null;
create index exercises_owner on public.exercises (owner_id);

-- ---------- Programs ----------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index programs_owner on public.programs (owner_id);
-- At most one active program per user.
create unique index programs_one_active on public.programs (owner_id) where is_active;

create table public.program_days (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  position int not null,
  title text not null check (length(title) between 1 and 60),
  short_label text not null default '' check (length(short_label) <= 12),
  unique (program_id, position) deferrable initially deferred
);
create index program_days_program on public.program_days (program_id);

create table public.program_exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_id uuid not null references public.program_days (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position int not null,
  sets int not null default 3 check (sets between 1 and 10),
  rep_min int not null default 12 check (rep_min between 1 and 100),
  rep_max int not null default 12 check (rep_max between 1 and 100),
  increment numeric(5, 2) not null default 5 check (increment > 0),
  check (rep_min <= rep_max),
  unique (day_id, position) deferrable initially deferred
);
create index program_exercises_day on public.program_exercises (day_id);

-- ---------- Workouts (logged sessions) ----------
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id uuid references public.programs (id) on delete set null,
  day_id uuid references public.program_days (id) on delete set null,
  day_title text not null default '',      -- snapshot, survives program edits
  performed_at timestamptz not null default now(),
  notes text not null default '' check (length(notes) <= 2000),
  import_key text,                          -- makes imports safe to run twice
  created_at timestamptz not null default now()
);
create index workouts_owner_date on public.workouts (owner_id, performed_at desc);
create unique index workouts_import_key on public.workouts (owner_id, import_key) where import_key is not null;

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  exercise_name text not null,              -- snapshot
  position int not null,                    -- exercise order within the workout
  set_index int not null check (set_index >= 0),
  weight numeric(7, 2) check (weight >= 0),
  reps int check (reps between 0 and 1000),
  unit text not null default 'lb' check (unit in ('lb', 'kg'))
);
create index workout_sets_workout on public.workout_sets (workout_id);
create index workout_sets_owner_exercise on public.workout_sets (owner_id, exercise_id);

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.exercises enable row level security;
alter table public.programs enable row level security;
alter table public.program_days enable row level security;
alter table public.program_exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;

create policy "own profile" on public.profiles
  for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read library and own exercises" on public.exercises
  for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
create policy "write own exercises" on public.exercises
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and slug is null);
create policy "update own exercises" on public.exercises
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and slug is null);
create policy "delete own exercises" on public.exercises
  for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "own programs" on public.programs
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "own days" on public.program_days
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.programs p where p.id = program_id and p.owner_id = (select auth.uid()))
  );

create policy "own program exercises" on public.program_exercises
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.program_days d where d.id = day_id and d.owner_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.id = exercise_id
                and (e.owner_id is null or e.owner_id = (select auth.uid())))
  );

create policy "own workouts" on public.workouts
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (program_id is null or exists (select 1 from public.programs p where p.id = program_id and p.owner_id = (select auth.uid())))
    and (day_id is null or exists (select 1 from public.program_days d where d.id = day_id and d.owner_id = (select auth.uid())))
  );

create policy "own sets" on public.workout_sets
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.workouts w where w.id = workout_id and w.owner_id = (select auth.uid()))
    and (exercise_id is null or exists (select 1 from public.exercises e where e.id = exercise_id
                and (e.owner_id is null or e.owner_id = (select auth.uid()))))
  );

-- Signed-in users only; the anonymous role gets nothing.
revoke all on public.profiles, public.exercises, public.programs, public.program_days,
  public.program_exercises, public.workouts, public.workout_sets from anon;
grant select, insert, update, delete on public.profiles, public.exercises, public.programs,
  public.program_days, public.program_exercises, public.workouts, public.workout_sets to authenticated;

-- ---------- Functions the app calls ----------

-- Create a program with its days and exercises in one transaction. Runs as the caller, so RLS applies.
-- p_days: [{"title": "...", "short": "...", "exercises": [{"slug" | "exercise_id", "sets", "rep_min", "rep_max", "increment"}]}]
create function public.create_program(p_name text, p_days jsonb, p_activate boolean default true)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_program uuid;
  v_day uuid;
  v_ex uuid;
  d jsonb;
  e jsonb;
  di int := 0;
  ei int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then
    raise exception 'a program needs at least one day';
  end if;

  if p_activate then
    update public.programs set is_active = false where owner_id = auth.uid() and is_active;
  end if;
  insert into public.programs (name, is_active) values (p_name, p_activate) returning id into v_program;

  for d in select * from jsonb_array_elements(p_days) loop
    insert into public.program_days (program_id, position, title, short_label)
    values (v_program, di, d ->> 'title', coalesce(d ->> 'short', '')) returning id into v_day;
    ei := 0;
    for e in select * from jsonb_array_elements(coalesce(d -> 'exercises', '[]'::jsonb)) loop
      if e ? 'exercise_id' then
        v_ex := (e ->> 'exercise_id')::uuid;
      else
        select id into v_ex from public.exercises where slug = e ->> 'slug' and owner_id is null;
      end if;
      if v_ex is null then raise exception 'unknown exercise %', coalesce(e ->> 'slug', e ->> 'exercise_id'); end if;
      insert into public.program_exercises (day_id, exercise_id, position, sets, rep_min, rep_max, increment)
      values (v_day, v_ex, ei,
              coalesce((e ->> 'sets')::int, 3), coalesce((e ->> 'rep_min')::int, 12),
              coalesce((e ->> 'rep_max')::int, 12), coalesce((e ->> 'increment')::numeric, 5));
      ei := ei + 1;
    end loop;
    di := di + 1;
  end loop;
  return v_program;
end;
$$;

-- Save a finished workout and its sets in one transaction. Returns null when import_key was already used.
-- p: {"program_id", "day_id", "day_title", "performed_at", "notes", "import_key",
--     "sets": [{"exercise_id", "exercise_name", "position", "set_index", "weight", "reps", "unit"}]}
create function public.log_workout(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.workouts (program_id, day_id, day_title, performed_at, notes, import_key)
  values (
    nullif(p ->> 'program_id', '')::uuid,
    nullif(p ->> 'day_id', '')::uuid,
    coalesce(p ->> 'day_title', ''),
    coalesce((p ->> 'performed_at')::timestamptz, now()),
    coalesce(p ->> 'notes', ''),
    p ->> 'import_key'
  )
  on conflict (owner_id, import_key) where import_key is not null do nothing
  returning id into v_id;

  if v_id is null then return null; end if;

  insert into public.workout_sets (workout_id, exercise_id, exercise_name, position, set_index, weight, reps, unit)
  select v_id,
         nullif(s ->> 'exercise_id', '')::uuid,
         s ->> 'exercise_name',
         (s ->> 'position')::int,
         (s ->> 'set_index')::int,
         nullif(s ->> 'weight', '')::numeric,
         nullif(s ->> 'reps', '')::int,
         coalesce(s ->> 'unit', 'lb')
  from jsonb_array_elements(coalesce(p -> 'sets', '[]'::jsonb)) as s;
  return v_id;
end;
$$;

-- Permanently delete the signed-in user and, through cascades, all of their data.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.create_program(text, jsonb, boolean) from public, anon;
revoke execute on function public.log_workout(jsonb) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.create_program(text, jsonb, boolean) to authenticated;
grant execute on function public.log_workout(jsonb) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
