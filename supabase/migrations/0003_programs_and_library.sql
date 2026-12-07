-- Phase 2: structured exercise data for the big library, and functions for managing several programs.

-- ---------- Exercises: structured muscles, images and metadata ----------
alter table public.exercises
  add column primary_muscles text[] not null default '{}',
  add column secondary_muscles text[] not null default '{}',
  add column category text not null default 'strength',
  add column level text,
  add column mechanic text,
  add column force text,
  add column images text[] not null default '{}',   -- paths relative to the image CDN base the app uses
  add column source text not null default 'custom',   -- 'split' (hand-written), 'free-exercise-db', or 'custom'
  add column source_id text;

-- Muscle names follow the free-exercise-db vocabulary so filters and weekly volume work across every exercise.
alter table public.exercises
  add constraint exercises_muscles_known check (
    primary_muscles <@ array['abdominals','abductors','adductors','biceps','calves','chest','forearms','glutes',
      'hamstrings','lats','lower back','middle back','neck','quadriceps','shoulders','traps','triceps']::text[]
    and secondary_muscles <@ array['abdominals','abductors','adductors','biceps','calves','chest','forearms','glutes',
      'hamstrings','lats','lower back','middle back','neck','quadriceps','shoulders','traps','triceps']::text[]
  ),
  add constraint exercises_category_known check (
    category in ('strength','powerlifting','olympic weightlifting','strongman','plyometrics','cardio','stretching')
  ),
  add constraint exercises_text_limits check (
    length(hint) <= 120 and length(muscles) <= 200 and length(equipment) <= 40 and length(tip) <= 500
    and cardinality(steps) <= 30 and cardinality(images) <= 10
  );

-- A custom exercise still used in a program can't be deleted on its own, but deleting the whole account
-- (which removes the program in the same statement) must work. NO ACTION checks at the end of the
-- statement; RESTRICT checked immediately and blocked account deletion.
alter table public.program_exercises drop constraint program_exercises_exercise_id_fkey;
alter table public.program_exercises add constraint program_exercises_exercise_id_fkey
  foreign key (exercise_id) references public.exercises (id) on delete no action;

-- Existing library rows were hand-written for Split.
update public.exercises set source = 'split' where owner_id is null;

-- Custom exercises must stay marked custom.
drop policy "write own exercises" on public.exercises;
drop policy "update own exercises" on public.exercises;
create policy "write own exercises" on public.exercises
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and slug is null and source = 'custom' and cardinality(images) = 0);
create policy "update own exercises" on public.exercises
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and slug is null and source = 'custom' and cardinality(images) = 0);

-- ---------- Programs ----------
alter table public.programs add column updated_at timestamptz not null default now();

-- Make one program active. Two statements, so the one-active-program index never sees two at once.
create function public.set_active_program(p_program_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.programs where id = p_program_id and owner_id = auth.uid()) then
    raise exception 'program not found';
  end if;
  update public.programs set is_active = false where owner_id = auth.uid() and is_active and id <> p_program_id;
  update public.programs set is_active = true where id = p_program_id;
end;
$$;

-- Save an edited program in one transaction.
-- Rows sent with an "id" are updated in place (so history and in-progress sets stay linked);
-- rows without one are created; rows left out are deleted. Exercises may move between days.
-- p_days: [{"id"?, "title", "short", "exercises": [{"id"?, "exercise_id", "sets", "rep_min", "rep_max", "increment"}]}]
create function public.save_program(p_program_id uuid, p_name text, p_days jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d jsonb;
  e jsonb;
  di int := 0;
  ei int;
  v_day uuid;
  v_pe uuid;
  keep_days uuid[];
  keep_pes uuid[];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.programs where id = p_program_id and owner_id = auth.uid()) then
    raise exception 'program not found';
  end if;
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then
    raise exception 'a program needs at least one day';
  end if;
  if jsonb_array_length(p_days) > 14 then raise exception 'a program can have at most 14 days'; end if;

  update public.programs set name = p_name, updated_at = now() where id = p_program_id;

  -- Ids the client wants to keep. Anything else in this program goes.
  select coalesce(array_agg((x ->> 'id')::uuid), '{}') into keep_days
    from jsonb_array_elements(p_days) x where x ? 'id' and x ->> 'id' <> '';
  select coalesce(array_agg((y ->> 'id')::uuid), '{}') into keep_pes
    from jsonb_array_elements(p_days) x, jsonb_array_elements(coalesce(x -> 'exercises', '[]'::jsonb)) y
    where y ? 'id' and y ->> 'id' <> '';

  delete from public.program_exercises pe using public.program_days pd
    where pe.day_id = pd.id and pd.program_id = p_program_id and not (pe.id = any(keep_pes));
  delete from public.program_days where program_id = p_program_id and not (id = any(keep_days));

  for d in select * from jsonb_array_elements(p_days) loop
    v_day := null;
    if d ? 'id' and d ->> 'id' <> '' then
      update public.program_days
        set position = di, title = d ->> 'title', short_label = coalesce(d ->> 'short', '')
        where id = (d ->> 'id')::uuid and program_id = p_program_id
        returning id into v_day;
      if v_day is null then raise exception 'day % is not part of this program', d ->> 'id'; end if;
    else
      insert into public.program_days (program_id, position, title, short_label)
        values (p_program_id, di, d ->> 'title', coalesce(d ->> 'short', '')) returning id into v_day;
    end if;

    ei := 0;
    for e in select * from jsonb_array_elements(coalesce(d -> 'exercises', '[]'::jsonb)) loop
      if ei >= 30 then raise exception 'a day can have at most 30 exercises'; end if;
      if e ? 'id' and e ->> 'id' <> '' then
        update public.program_exercises pe
          set day_id = v_day, exercise_id = (e ->> 'exercise_id')::uuid, position = ei,
              sets = coalesce((e ->> 'sets')::int, 3), rep_min = coalesce((e ->> 'rep_min')::int, 12),
              rep_max = coalesce((e ->> 'rep_max')::int, 12), increment = coalesce((e ->> 'increment')::numeric, 5)
          from public.program_days pd
          where pe.id = (e ->> 'id')::uuid and pe.day_id = pd.id and pd.program_id = p_program_id
          returning pe.id into v_pe;
        if v_pe is null then raise exception 'exercise row % is not part of this program', e ->> 'id'; end if;
      else
        insert into public.program_exercises (day_id, exercise_id, position, sets, rep_min, rep_max, increment)
          values (v_day, (e ->> 'exercise_id')::uuid, ei,
                  coalesce((e ->> 'sets')::int, 3), coalesce((e ->> 'rep_min')::int, 12),
                  coalesce((e ->> 'rep_max')::int, 12), coalesce((e ->> 'increment')::numeric, 5));
      end if;
      v_pe := null;
      ei := ei + 1;
    end loop;
    di := di + 1;
  end loop;
  return p_program_id;
end;
$$;

revoke execute on function public.set_active_program(uuid) from public, anon;
revoke execute on function public.save_program(uuid, text, jsonb) from public, anon;
grant execute on function public.set_active_program(uuid) to authenticated;
grant execute on function public.save_program(uuid, text, jsonb) to authenticated;
