import type { Program, Workout } from './types'

/** Local calendar date as YYYY-MM-DD (workouts are stored in UTC; people think in local days). */
export function dateKey(d: Date | string) {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)
export const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()

/** Weeks of a month, Monday first. Days outside the month are null. */
export function monthGrid(month: Date): (Date | null)[][] {
  const first = monthStart(month)
  const lead = (first.getDay() + 6) % 7 // Monday = 0
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = [...Array(lead).fill(null)]
  for (let i = 1; i <= days; i++) cells.push(new Date(first.getFullYear(), first.getMonth(), i))
  while (cells.length % 7) cells.push(null)
  const weeks: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export function groupByDay(workouts: Workout[]) {
  const map = new Map<string, Workout[]>()
  for (const w of workouts) {
    const k = dateKey(w.performed_at)
    map.set(k, [...(map.get(k) ?? []), w])
  }
  return map
}

/** Monday 00:00 of the week containing d. */
export function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

/** Consecutive weeks with at least one workout, counting back from this week (or last week, if none yet this week). */
export function weekStreak(workouts: Workout[], today = new Date()) {
  const weeks = new Set(workouts.map(w => weekStart(new Date(w.performed_at)).getTime()))
  let cursor = weekStart(today)
  if (!weeks.has(cursor.getTime())) cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 7)
  let n = 0
  while (weeks.has(cursor.getTime())) {
    n++
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 7)
  }
  return n
}

const CAT = 6

/** A short label and a colour slot (1–6) for a workout, matching the program day it came from when possible. */
export function workoutTag(w: Workout, program: Program) {
  const day = program.program_days.find(d => d.id === w.day_id)
  if (day) return { label: day.short_label || day.title, color: (day.position % CAT) + 1 }
  const title = w.day_title || 'Workout'
  let h = 0
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const label = title.length <= 8 ? title : title.split(/[\s&/]+/).filter(Boolean)[0].slice(0, 7)
  return { label, color: (h % CAT) + 1 }
}
