// Program templates. Each exercise is a library slug (see supabase/migrations/0004_seed_library_full.sql).
export type TemplateExercise = { slug: string; sets?: number; rep_min?: number; rep_max?: number; increment?: number }
/** A day of a split: what it trains (muscle group labels from MUSCLE_GROUPS) and suggested exercises. */
export type TemplateDay = { title: string; short: string; muscles: string[]; exercises: TemplateExercise[] }
export type Template = { id: string; name: string; summary: string; level: string; days: TemplateDay[] }

const ex = (slug: string, sets: number, rep_min: number, rep_max: number, increment = 5): TemplateExercise =>
  ({ slug, sets, rep_min, rep_max, increment })
// Heavy compound / accessory / small-muscle presets
const H = (s: string) => ex(s, 3, 6, 10)
const A = (s: string) => ex(s, 3, 8, 12)
const S = (s: string) => ex(s, 3, 10, 15, 2.5)

export const TEMPLATES: Template[] = [
  {
    id: 'ppl', name: 'Push / Pull / Legs', level: 'All levels',
    summary: 'Three days, each muscle once a week. Run it twice a week for six days of training.',
    days: [
      { title: 'Push', short: 'Push', muscles: ['Chest', 'Shoulders', 'Triceps'], exercises: [H('barbell-bench-press-medium-grip'), A('incline-dumbbell-bench'), A('dumbbell-shoulder-press'), S('cable-lateral-raise'), S('triceps-pushdown'), S('overhead-triceps-extension')] },
      { title: 'Pull', short: 'Pull', muscles: ['Back', 'Biceps'], exercises: [H('pullups'), H('bent-over-barbell-row'), A('lat-pulldown'), S('face-pull'), A('barbell-curl'), S('hammer-curls')] },
      { title: 'Legs', short: 'Legs', muscles: ['Quads', 'Hamstrings', 'Glutes', 'Calves'], exercises: [H('barbell-squat'), A('romanian-deadlift'), A('leg-press'), S('seated-leg-curl'), S('leg-extension'), S('standing-calf-raises')] },
    ],
  },
  {
    id: 'upper-lower', name: 'Upper / Lower', level: 'Beginner to intermediate',
    summary: 'Four days, every muscle twice a week. A strong default if you train four times a week.',
    days: [
      { title: 'Upper A', short: 'Up A', muscles: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'], exercises: [H('barbell-bench-press-medium-grip'), H('bent-over-barbell-row'), A('dumbbell-shoulder-press'), A('lat-pulldown'), S('barbell-curl'), S('triceps-pushdown')] },
      { title: 'Lower A', short: 'Low A', muscles: ['Quads', 'Hamstrings', 'Calves', 'Abs'], exercises: [H('barbell-squat'), A('romanian-deadlift'), S('seated-leg-curl'), S('standing-calf-raises'), ex('plank', 3, 30, 60, 5)] },
      { title: 'Upper B', short: 'Up B', muscles: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'], exercises: [A('incline-dumbbell-bench'), H('pullups'), A('one-arm-dumbbell-row'), S('side-lateral-raise'), S('hammer-curls'), S('ez-bar-skullcrusher')] },
      { title: 'Lower B', short: 'Low B', muscles: ['Hamstrings', 'Quads', 'Glutes', 'Calves', 'Abs'], exercises: [ex('barbell-deadlift', 3, 3, 6, 10), A('leg-press'), A('dumbbell-lunges'), S('leg-extension'), S('seated-calf-raise'), S('hanging-leg-raise')] },
    ],
  },
  {
    id: 'full-body', name: 'Full Body', level: 'Beginner',
    summary: 'Three days a week, the whole body each session. Simple and hard to beat when starting out.',
    days: [
      { title: 'Full Body A', short: 'A', muscles: ['Quads', 'Chest', 'Back', 'Shoulders', 'Biceps'], exercises: [H('barbell-squat'), H('barbell-bench-press-medium-grip'), H('bent-over-barbell-row'), S('side-lateral-raise'), S('barbell-curl')] },
      { title: 'Full Body B', short: 'B', muscles: ['Hamstrings', 'Shoulders', 'Back', 'Quads', 'Triceps'], exercises: [A('romanian-deadlift'), H('standing-military-press'), A('lat-pulldown'), A('dumbbell-lunges'), S('triceps-pushdown')] },
      { title: 'Full Body C', short: 'C', muscles: ['Quads', 'Chest', 'Back', 'Shoulders', 'Abs'], exercises: [A('leg-press'), A('incline-dumbbell-bench'), A('seated-cable-row'), S('face-pull'), S('cable-crunch')] },
    ],
  },
  {
    id: 'five-day', name: 'Five-Day Split', level: 'Intermediate',
    summary: 'One or two muscle groups a day, five days a week. Suggested picks are all 3 × 12.',
    days: [
      { title: 'Shoulders & Arms', short: 'Sh/Arm', muscles: ['Shoulders', 'Biceps', 'Triceps'], exercises: ['shoulder-press', 'cable-lateral-raise', 'cable-front-raise', 'incline-dumbbell-curl', 'dips', 'reverse-ez-bar-curl'].map(s => ex(s, 3, 12, 12)) },
      { title: 'Chest & Triceps', short: 'Ch/Tri', muscles: ['Chest', 'Triceps'], exercises: ['dumbbell-bench-press', 'chest-fly', 'incline-smith-press', 'triceps-pushdown', 'overhead-triceps-extension', 'reverse-grip-pushdown'].map(s => ex(s, 3, 12, 12)) },
      { title: 'Back & Biceps', short: 'Bk/Bi', muscles: ['Back', 'Biceps', 'Shoulders'], exercises: ['seated-cable-row', 'lat-pulldown', 'reverse-pec-deck', 'cable-ez-bar-curl', 'rope-hammer-curl', 'bayesian-curl'].map(s => ex(s, 3, 12, 12)) },
      { title: 'Chest & Back', short: 'Ch/Bk', muscles: ['Chest', 'Back'], exercises: ['incline-dumbbell-bench', 'chest-fly', 'machine-chest-press', 'straight-arm-pulldown', 'dumbbell-shrug', 'back-extension-45'].map(s => ex(s, 3, 12, 12)) },
      { title: 'Legs', short: 'Legs', muscles: ['Quads', 'Hamstrings', 'Calves', 'Hips'], exercises: ['leg-press', 'seated-leg-curl', 'horizontal-calf-raise', 'hip-adduction', 'hip-abduction', 'leg-extension'].map(s => ex(s, 3, 12, 12)) },
    ],
  },
]

/** Build your own split: the user names the days and picks each day's muscles. */
export const CUSTOM: Template = {
  id: 'custom', name: 'Custom split', level: 'Your call',
  summary: 'Name your own days and choose what each one trains.',
  days: [
    { title: 'Day 1', short: 'Day 1', muscles: [], exercises: [] },
    { title: 'Day 2', short: 'Day 2', muscles: [], exercises: [] },
    { title: 'Day 3', short: 'Day 3', muscles: [], exercises: [] },
  ],
}

export const FIVE_DAY_SPLIT = TEMPLATES.find(t => t.id === 'five-day')!
