export type Unit = 'lb' | 'kg'

export type Profile = { id: string; display_name: string | null; unit: Unit }

export type Muscle =
  | 'abdominals' | 'abductors' | 'adductors' | 'biceps' | 'calves' | 'chest' | 'forearms' | 'glutes'
  | 'hamstrings' | 'lats' | 'lower back' | 'middle back' | 'neck' | 'quadriceps' | 'shoulders' | 'traps' | 'triceps'

/** What the library list needs; no long text. */
export type ExerciseSummary = {
  id: string
  slug: string | null
  owner_id: string | null
  name: string
  hint: string
  equipment: string
  primary_muscles: Muscle[]
  secondary_muscles: Muscle[]
  category: string
  level: string | null
  mechanic: string | null
  images: string[]
  source: 'split' | 'free-exercise-db' | 'custom'
}

export type Exercise = ExerciseSummary & { muscles: string; steps: string[]; tip: string }

export type ProgramSummary = { id: string; name: string; is_active: boolean; updated_at: string; day_count: number }

export type ProgramExercise = {
  id: string
  position: number
  sets: number
  rep_min: number
  rep_max: number
  increment: number
  exercise: Exercise
}

export type ProgramDay = {
  id: string
  position: number
  title: string
  short_label: string
  program_exercises: ProgramExercise[]
}

export type Program = { id: string; name: string; program_days: ProgramDay[] }

export type WorkoutSet = {
  id: string
  exercise_id: string | null
  exercise_name: string
  position: number
  set_index: number
  weight: number | null
  reps: number | null
  unit: Unit
}

export type Workout = {
  id: string
  day_id: string | null
  day_title: string
  performed_at: string
  notes: string
  workout_sets: WorkoutSet[]
}

/** A set being typed in, before the workout is finished. Strings so inputs stay editable. */
export type SetEntry = { w: string; r: string }

export type NewWorkout = {
  program_id: string | null
  day_id: string | null
  day_title: string
  performed_at?: string
  notes?: string
  import_key?: string
  sets: {
    exercise_id: string | null
    exercise_name: string
    position: number
    set_index: number
    weight: number | null
    reps: number | null
    unit: Unit
  }[]
}
