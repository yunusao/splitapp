// Import from the original single-user version of the app (data kept in this browser, or its backup file).
import { librarySlugs, logWorkout } from './api'
import { LEGACY_TO_SLUG } from './catalog'
import { FIVE_DAY_SPLIT } from './templates'
import type { NewWorkout, Program } from './types'

type LegacySession = { id: string; date: string; day: number; entries: { exId: string; sets: { w: string; r: string }[] }[] }
export type LegacyData = { history: LegacySession[] }

const LEGACY_KEY = 'five-day-split:v1'
const doneKey = (uid: string) => `split:legacy-imported:${uid}`

export function parseLegacy(raw: unknown): LegacyData | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as LegacyData).history)) return null
  const history = (raw as LegacyData).history.filter(
    s => s && typeof s.id === 'string' && typeof s.date === 'string' && Array.isArray(s.entries),
  )
  return { history }
}

export function readDeviceLegacy(uid: string): LegacyData | null {
  try {
    if (localStorage.getItem(doneKey(uid))) return null
    const raw = localStorage.getItem(LEGACY_KEY)
    const data = raw ? parseLegacy(JSON.parse(raw)) : null
    return data && data.history.length ? data : null
  } catch {
    return null
  }
}

export function dismissDeviceLegacy(uid: string) {
  try { localStorage.setItem(doneKey(uid), new Date().toISOString()) } catch { /* storage blocked */ }
}

const legacyDayTitle = (i: number) => FIVE_DAY_SPLIT.days[i]?.title ?? `Day ${i + 1}`

/** Imports old workouts. Safe to run twice: each session has an import key, so repeats are skipped. */
export async function importLegacy(data: LegacyData, program: Program | null) {
  const slugToId = await librarySlugs()
  let imported = 0, skipped = 0
  // Oldest first, so history reads in order if the import stops partway
  for (const s of [...data.history].reverse()) {
    const title = legacyDayTitle(s.day)
    const day = program?.program_days.find(d => d.position === s.day && d.title === title) ?? null
    const sets: NewWorkout['sets'] = []
    s.entries.forEach((e, position) => {
      const slug = LEGACY_TO_SLUG[e.exId]
      const exerciseId = slug ? slugToId[slug] ?? null : null
      const name = day?.program_exercises.find(pe => pe.exercise.id === exerciseId)?.exercise.name
        ?? slug?.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) ?? e.exId
      e.sets.forEach((st, set_index) => {
        const weight = parseFloat(st.w)
        const reps = parseInt(st.r, 10)
        if (!Number.isFinite(weight) && !Number.isFinite(reps)) return
        sets.push({
          exercise_id: exerciseId, exercise_name: name, position, set_index,
          weight: Number.isFinite(weight) ? weight : null, reps: Number.isFinite(reps) ? reps : null, unit: 'lb',
        })
      })
    })
    if (!sets.length) continue
    const id = await logWorkout({
      program_id: day ? program!.id : null, day_id: day?.id ?? null, day_title: title,
      performed_at: s.date, import_key: `legacy:${s.id}`, sets,
    })
    if (id) imported++
    else skipped++
  }
  return { imported, skipped }
}
