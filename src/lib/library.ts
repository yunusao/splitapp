import { useCallback, useEffect, useState } from 'react'
import { listLibrary } from './api'
import { TEMPLATES } from './templates'
import type { ExerciseSummary, Muscle } from './types'

/** Staples used in the templates rank above obscure variations in search. */
const POPULAR = new Set(TEMPLATES.flatMap(t => t.days.flatMap(d => d.exercises.map(e => e.slug))))

// ---------- Muscles ----------
export const MUSCLE_LABEL: Record<Muscle, string> = {
  abdominals: 'Abs', abductors: 'Outer hips', adductors: 'Inner thighs', biceps: 'Biceps', calves: 'Calves',
  chest: 'Chest', forearms: 'Forearms', glutes: 'Glutes', hamstrings: 'Hamstrings', lats: 'Lats',
  'lower back': 'Lower back', 'middle back': 'Mid back', neck: 'Neck', quadriceps: 'Quads',
  shoulders: 'Shoulders', traps: 'Traps', triceps: 'Triceps',
}
export const MUSCLES = Object.keys(MUSCLE_LABEL) as Muscle[]

/** Filter chips group the 17 muscles the way people think about training. */
export const MUSCLE_GROUPS: { label: string; muscles: Muscle[] }[] = [
  { label: 'Chest', muscles: ['chest'] },
  { label: 'Back', muscles: ['lats', 'middle back', 'lower back', 'traps'] },
  { label: 'Shoulders', muscles: ['shoulders'] },
  { label: 'Biceps', muscles: ['biceps'] },
  { label: 'Triceps', muscles: ['triceps'] },
  { label: 'Forearms', muscles: ['forearms'] },
  { label: 'Quads', muscles: ['quadriceps'] },
  { label: 'Hamstrings', muscles: ['hamstrings'] },
  { label: 'Glutes', muscles: ['glutes'] },
  { label: 'Calves', muscles: ['calves'] },
  { label: 'Hips', muscles: ['abductors', 'adductors'] },
  { label: 'Abs', muscles: ['abdominals'] },
]

export const muscleList = (ms: Muscle[]) => ms.map(m => MUSCLE_LABEL[m] ?? m).join(', ')

export const EQUIPMENT = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Smith machine', 'EZ bar', 'Kettlebell', 'Bands', 'Bodyweight', 'Medicine ball', 'Exercise ball', 'Other']

// ---------- Images ----------
// Library photos come from free-exercise-db (public domain), pinned to one commit so they never change under us.
const COMMIT = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5'
export const IMAGE_BASES = [
  `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${COMMIT}/exercises/`,
  `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${COMMIT}/exercises/`,
]
export const imageUrl = (path: string, base = 0) => IMAGE_BASES[base] + path

// ---------- Search ----------
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()

export type LibraryFilter = { query: string; group: string | null; equipment: string | null; mineOnly: boolean }

export function filterLibrary(all: ExerciseSummary[], f: LibraryFilter): ExerciseSummary[] {
  const tokens = norm(f.query).split(' ').filter(Boolean)
  const group = MUSCLE_GROUPS.find(g => g.label === f.group)
  const scored: { x: ExerciseSummary; score: number }[] = []
  for (const x of all) {
    if (f.mineOnly && x.source !== 'custom') continue
    if (f.equipment && x.equipment !== f.equipment) continue
    if (group && !x.primary_muscles.some(m => group.muscles.includes(m))) continue
    const name = norm(x.name)
    if (tokens.length && !tokens.every(t => name.includes(t))) continue
    // Rank: your own, then Split's curated set, then name matches that start with the query
    let score = 0
    if (x.source === 'custom') score -= 30
    if (x.source === 'split') score -= 20
    if (x.slug && POPULAR.has(x.slug)) score -= 15
    if (tokens.length && name.startsWith(tokens[0])) score -= 10
    if (x.mechanic === 'compound') score -= 1
    scored.push({ x, score })
  }
  return scored.sort((a, b) => a.score - b.score || a.x.name.localeCompare(b.x.name)).map(s => s.x)
}

// ---------- Shared cache ----------
let cache: ExerciseSummary[] | null = null
let inflight: Promise<ExerciseSummary[]> | null = null
const listeners = new Set<(x: ExerciseSummary[]) => void>()

async function load(force = false) {
  if (cache && !force) return cache
  inflight ??= listLibrary().finally(() => { inflight = null })
  cache = await inflight
  listeners.forEach(l => l(cache!))
  return cache
}

export function clearLibraryCache() { cache = null }

/** The whole library, loaded once per session and shared by every screen. */
export function useLibrary() {
  const [items, setItems] = useState<ExerciseSummary[] | null>(cache)
  const [error, setError] = useState('')
  useEffect(() => {
    listeners.add(setItems)
    load().then(setItems).catch(e => setError(e instanceof Error ? e.message : String(e)))
    return () => { listeners.delete(setItems) }
  }, [])
  const refresh = useCallback(() => load(true).catch(e => setError(e instanceof Error ? e.message : String(e))), [])
  return { items, error, refresh }
}
