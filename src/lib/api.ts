import { supabase } from './supabase'
import type { Template } from './templates'
import type { Exercise, ExerciseSummary, Muscle, NewWorkout, Profile, Program, ProgramSummary, Unit, Workout } from './types'

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

export async function getProfile(uid: string): Promise<Profile> {
  const data = check(await supabase.from('profiles').select('id, display_name, unit').eq('id', uid).maybeSingle())
  if (data) return data as Profile
  // The signup trigger normally creates this row; create it if it is missing.
  return check(await supabase.from('profiles').insert({ id: uid }).select('id, display_name, unit').single()) as Profile
}

export async function updateUnit(uid: string, unit: Unit) {
  check(await supabase.from('profiles').update({ unit }).eq('id', uid))
}

const EXERCISE_FULL = 'id, slug, owner_id, name, hint, muscles, equipment, steps, tip, primary_muscles, secondary_muscles, category, level, mechanic, images, source'
const EXERCISE_SUMMARY = 'id, slug, owner_id, name, hint, equipment, primary_muscles, secondary_muscles, category, level, mechanic, images, source'

const PROGRAM_SELECT = `id, name,
  program_days (id, position, title, short_label,
    program_exercises (id, position, sets, rep_min, rep_max, increment,
      exercise:exercises (${EXERCISE_FULL})))`

function normalize(program: Program): Program {
  program.program_days.sort((a, b) => a.position - b.position)
  for (const d of program.program_days) {
    d.program_exercises.sort((a, b) => a.position - b.position)
    for (const pe of d.program_exercises) pe.increment = Number(pe.increment)
  }
  return program
}

export async function getActiveProgram(): Promise<Program | null> {
  const data = check(await supabase.from('programs').select(PROGRAM_SELECT).eq('is_active', true).maybeSingle())
  return data ? normalize(data as unknown as Program) : null
}

export async function getProgram(id: string): Promise<Program> {
  const data = check(await supabase.from('programs').select(PROGRAM_SELECT).eq('id', id).single())
  return normalize(data as unknown as Program)
}

export async function listPrograms(): Promise<ProgramSummary[]> {
  const data = check(await supabase.from('programs').select('id, name, is_active, updated_at, program_days(count)').order('updated_at', { ascending: false }))
  return (data as unknown as (Omit<ProgramSummary, 'day_count'> & { program_days: { count: number }[] })[]).map(p => ({
    id: p.id, name: p.name, is_active: p.is_active, updated_at: p.updated_at, day_count: p.program_days[0]?.count ?? 0,
  }))
}

export async function createProgram(name: string, days: unknown, activate: boolean): Promise<string> {
  return check(await supabase.rpc('create_program', { p_name: name, p_days: days, p_activate: activate })) as string
}

export async function createProgramFromTemplate(t: Template, activate = true): Promise<string> {
  return createProgram(t.name, t.days, activate)
}

export type SaveDay = {
  id?: string
  title: string
  short: string
  exercises: { id?: string; exercise_id: string; sets: number; rep_min: number; rep_max: number; increment: number }[]
}

export async function saveProgram(id: string, name: string, days: SaveDay[]) {
  check(await supabase.rpc('save_program', { p_program_id: id, p_name: name, p_days: days }))
}

export async function setActiveProgram(id: string) {
  check(await supabase.rpc('set_active_program', { p_program_id: id }))
}

export async function deleteProgram(id: string) {
  check(await supabase.from('programs').delete().eq('id', id))
}

export async function duplicateProgram(p: Program): Promise<string> {
  const days = p.program_days.map(d => ({
    title: d.title, short: d.short_label,
    exercises: d.program_exercises.map(pe => ({ exercise_id: pe.exercise.id, sets: pe.sets, rep_min: pe.rep_min, rep_max: pe.rep_max, increment: pe.increment })),
  }))
  return createProgram(`${p.name} (copy)`.slice(0, 80), days, false)
}

// ---------- Exercise library ----------

/** Every exercise this user can see: the shared library plus their own. Paged past the API's row cap. */
export async function listLibrary(): Promise<ExerciseSummary[]> {
  const page = 1000
  const out: ExerciseSummary[] = []
  for (let from = 0; ; from += page) {
    const data = check(await supabase.from('exercises').select(EXERCISE_SUMMARY).order('name').range(from, from + page - 1)) as ExerciseSummary[]
    out.push(...data)
    if (data.length < page) return out
  }
}

export async function getExercise(id: string): Promise<Exercise> {
  return check(await supabase.from('exercises').select(EXERCISE_FULL).eq('id', id).single()) as Exercise
}

export type CustomExerciseInput = {
  name: string
  equipment: string
  primary_muscles: Muscle[]
  secondary_muscles: Muscle[]
  steps: string[]
  tip: string
}

export async function createCustomExercise(uid: string, x: CustomExerciseInput): Promise<Exercise> {
  return check(await supabase.from('exercises').insert({ ...x, owner_id: uid, source: 'custom', muscles: '' }).select(EXERCISE_FULL).single()) as Exercise
}

export async function updateCustomExercise(id: string, x: CustomExerciseInput): Promise<Exercise> {
  return check(await supabase.from('exercises').update(x).eq('id', id).select(EXERCISE_FULL).single()) as Exercise
}

/** Fails with a readable message when the exercise is still in a program. */
export async function deleteCustomExercise(id: string) {
  const res = await supabase.from('exercises').delete().eq('id', id)
  if (res.error) {
    if (/foreign key|violates/i.test(res.error.message)) throw new Error('This exercise is still in one of your programs. Remove it there first.')
    throw new Error(res.error.message)
  }
}

const WORKOUT_SELECT = `id, day_id, day_title, performed_at, notes,
  workout_sets (id, exercise_id, exercise_name, position, set_index, weight, reps, unit)`

export async function listWorkouts(limit = 500): Promise<Workout[]> {
  const data = check(await supabase.from('workouts').select(WORKOUT_SELECT).order('performed_at', { ascending: false }).limit(limit))
  const workouts = (data ?? []) as unknown as Workout[]
  for (const w of workouts) {
    w.workout_sets.sort((a, b) => a.position - b.position || a.set_index - b.set_index)
    for (const s of w.workout_sets) s.weight = s.weight === null ? null : Number(s.weight)
  }
  return workouts
}

/** Saves a workout. Returns null when its import_key was already imported. */
export async function logWorkout(w: NewWorkout): Promise<string | null> {
  return check(await supabase.rpc('log_workout', { p: w })) as string | null
}

export async function deleteWorkout(id: string) {
  check(await supabase.from('workouts').delete().eq('id', id))
}

export async function librarySlugs(): Promise<Record<string, string>> {
  const data = check(await supabase.from('exercises').select('id, slug').is('owner_id', null)) as { id: string; slug: string }[]
  return Object.fromEntries(data.map(r => [r.slug, r.id]))
}

export async function deleteAccount() {
  check(await supabase.rpc('delete_my_account'))
  await supabase.auth.signOut({ scope: 'local' })
}
