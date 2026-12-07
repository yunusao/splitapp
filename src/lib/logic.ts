import type { ExerciseSummary, ProgramExercise, SetEntry, Unit, Workout, WorkoutSet } from './types'

export const blankSets = (n: number): SetEntry[] => Array.from({ length: n }, () => ({ w: '', r: '' }))

export const isEmpty = (sets: SetEntry[] | undefined) => !sets || sets.every(s => !s.w && !s.r)

export const toNum = (v: string): number | null => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : null
}

export const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''))

export const targetLabel = (pe: Pick<ProgramExercise, 'sets' | 'rep_min' | 'rep_max'>) =>
  `${pe.sets} × ${pe.rep_min === pe.rep_max ? pe.rep_max : `${pe.rep_min}–${pe.rep_max}`}`

/** Every planned set reached the top of the rep range. */
export function hitTarget(reps: (number | null)[], pe: Pick<ProgramExercise, 'sets' | 'rep_max'>) {
  return reps.length >= pe.sets && reps.slice(0, pe.sets).every(r => (r ?? 0) >= pe.rep_max)
}

export const draftHitTarget = (sets: SetEntry[], pe: ProgramExercise) =>
  hitTarget(sets.map(s => (s.r ? parseInt(s.r, 10) : null)), pe)

export type LastSession = { date: string; sets: WorkoutSet[]; top: number | null; hit: boolean }

/** The most recent logged session of an exercise. `workouts` must be newest first. */
export function lastSession(workouts: Workout[], pe: ProgramExercise): LastSession | null {
  for (const w of workouts) {
    const sets = w.workout_sets.filter(s => s.exercise_id === pe.exercise.id)
    if (sets.length) {
      const ws = sets.map(s => s.weight).filter((x): x is number => x !== null)
      return { date: w.performed_at, sets, top: ws.length ? Math.max(...ws) : null, hit: hitTarget(sets.map(s => s.reps), pe) }
    }
  }
  return null
}

/** Weight to aim for today: last top weight, plus the increment if the target was hit. */
export function suggestedWeight(last: LastSession | null, pe: ProgramExercise): string {
  if (!last || last.top === null) return ''
  return fmtNum(last.hit ? last.top + pe.increment : last.top)
}

export function fmtSets(sets: { weight: number | null; reps: number | null }[]) {
  return sets.map(s => `${s.weight === null ? '–' : fmtNum(s.weight)}×${s.reps ?? '–'}`).join(' · ')
}

export const fmtWeight = (n: number, unit: Unit) => `${fmtNum(n)} ${unit}`

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export const fmtShortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Heaviest set per session for one exercise, oldest first. */
export function progressFor(workouts: Workout[], exerciseId: string) {
  const out: { date: string; top: number; sets: WorkoutSet[]; unit: Unit }[] = []
  for (const w of workouts) {
    const sets = w.workout_sets.filter(s => s.exercise_id === exerciseId)
    const ws = sets.map(s => s.weight).filter((x): x is number => x !== null)
    if (ws.length) out.push({ date: w.performed_at, top: Math.max(...ws), sets, unit: sets[0].unit })
  }
  return out.reverse()
}

/** Groups a workout's sets by exercise, in the order they were done. */
export function groupSets(sets: WorkoutSet[]) {
  const groups: { name: string; exerciseId: string | null; sets: WorkoutSet[] }[] = []
  for (const s of sets) {
    const g = groups.find(x => x.name === s.exercise_name && x.exerciseId === s.exercise_id)
    if (g) g.sets.push(s)
    else groups.push({ name: s.exercise_name, exerciseId: s.exercise_id, sets: [s] })
  }
  return groups
}

/** Starting targets for a newly added exercise: heavier and fewer reps for compounds. */
export function defaultTargets(x: Pick<ExerciseSummary, 'mechanic'>) {
  return x.mechanic === 'compound'
    ? { sets: 3, rep_min: 6, rep_max: 10, increment: 5 }
    : { sets: 3, rep_min: 10, rep_max: 15, increment: 2.5 }
}
