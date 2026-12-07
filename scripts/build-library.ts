// Builds supabase/migrations/0004_seed_library_full.sql: Split's hand-written exercises plus the
// public-domain free-exercise-db dataset (https://github.com/yuhonas/free-exercise-db, Unlicense).
// Run: npm run gen:library
import { readFileSync, writeFileSync } from 'node:fs'
import { CATALOG } from '../src/lib/catalog'
import { HOW } from './howto'

type Fedb = {
  id: string; name: string; force: string | null; level: string; mechanic: string | null; equipment: string | null
  primaryMuscles: string[]; secondaryMuscles: string[]; instructions: string[]; category: string; images: string[]
}

const DATA: Fedb[] = JSON.parse(readFileSync(new URL('./data/free-exercise-db.json', import.meta.url), 'utf8'))
const KEEP_CATEGORIES = new Set(['strength', 'powerlifting', 'olympic weightlifting', 'strongman', 'plyometrics'])

// Split's hand-written exercises → the dataset entry they replace (images and muscle groups come from it).
export const SPLIT_TO_FEDB: Record<string, string | null> = {
  'shoulder-press': 'Machine_Shoulder_Military_Press',
  'cable-lateral-raise': 'Cable_Seated_Lateral_Raise',
  'cable-front-raise': 'Front_Cable_Raise',
  'incline-dumbbell-curl': 'Alternate_Incline_Dumbbell_Curl',
  'dips': 'Dips_-_Triceps_Version',
  'reverse-ez-bar-curl': 'Reverse_Barbell_Curl',
  'dumbbell-bench-press': 'Dumbbell_Bench_Press',
  'chest-fly': 'Butterfly',
  'incline-smith-press': 'Smith_Machine_Incline_Bench_Press',
  'triceps-pushdown': 'Triceps_Pushdown',
  'overhead-triceps-extension': 'Cable_Rope_Overhead_Triceps_Extension',
  'reverse-grip-pushdown': 'Reverse_Grip_Triceps_Pushdown',
  'seated-cable-row': 'Seated_Cable_Rows',
  'lat-pulldown': 'Wide-Grip_Lat_Pulldown',
  'reverse-pec-deck': 'Reverse_Machine_Flyes',
  'cable-ez-bar-curl': 'Standing_Biceps_Cable_Curl',
  'rope-hammer-curl': 'Cable_Hammer_Curls_-_Rope_Attachment',
  'bayesian-curl': null,
  'incline-dumbbell-bench': 'Incline_Dumbbell_Press',
  'machine-chest-press': 'Machine_Bench_Press',
  'straight-arm-pulldown': 'Straight-Arm_Pulldown',
  'dumbbell-shrug': 'Dumbbell_Shrug',
  'back-extension-45': 'Hyperextensions_Back_Extensions',
  'leg-press': 'Leg_Press',
  'seated-leg-curl': 'Seated_Leg_Curl',
  'horizontal-calf-raise': 'Calf_Press_On_The_Leg_Press_Machine',
  'hip-adduction': 'Thigh_Adductor',
  'hip-abduction': 'Thigh_Abductor',
  'leg-extension': 'Leg_Extensions',
}

const EQUIPMENT: Record<string, string> = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', cable: 'Cable', machine: 'Machine', 'body only': 'Bodyweight',
  kettlebells: 'Kettlebell', bands: 'Bands', 'medicine ball': 'Medicine ball', 'exercise ball': 'Exercise ball',
  'foam roll': 'Other', 'e-z curl bar': 'EZ bar', other: 'Other',
}
export const equipmentLabel = (x: Fedb) =>
  /smith/i.test(x.name) ? 'Smith machine' : EQUIPMENT[x.equipment ?? 'other'] ?? 'Other'

export const fedbSlug = (id: string) =>
  id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const BOILERPLATE = /^(repeat (for|as)|repeat\.?$)/i
const cleanSteps = (xs: string[]) => xs.map(s => s.trim()).filter(s => s && !BOILERPLATE.test(s)).slice(0, 30)

type Row = {
  slug: string; name: string; hint: string; muscles: string; equipment: string; steps: string[]; tip: string
  primary: string[]; secondary: string[]; category: string; level: string | null; mechanic: string | null
  force: string | null; images: string[]; source: string; source_id: string | null
}

export function buildRows(): Row[] {
  const byId = new Map(DATA.map(x => [x.id, x]))
  const replaced = new Set(Object.values(SPLIT_TO_FEDB).filter(Boolean) as string[])
  const rows: Row[] = []

  for (const c of CATALOG) {
    const h = HOW[c.legacyIds[0]]
    const f = SPLIT_TO_FEDB[c.slug] ? byId.get(SPLIT_TO_FEDB[c.slug]!) : undefined
    if (SPLIT_TO_FEDB[c.slug] && !f) throw new Error(`missing dataset entry for ${c.slug}`)
    rows.push({
      slug: c.slug, name: c.name, hint: c.hint, muscles: h.muscles, equipment: c.equipment,
      steps: h.steps, tip: h.tip,
      primary: f?.primaryMuscles ?? ['biceps'], secondary: f?.secondaryMuscles ?? ['forearms'],
      category: 'strength', level: f?.level ?? 'beginner', mechanic: f?.mechanic ?? 'isolation', force: f?.force ?? 'pull',
      images: f?.images ?? [], source: 'split', source_id: f?.id ?? null,
    })
  }

  const taken = new Set(rows.map(r => r.slug))
  for (const x of DATA) {
    if (!KEEP_CATEGORIES.has(x.category) || replaced.has(x.id)) continue
    let slug = fedbSlug(x.id)
    while (taken.has(slug)) slug += '-2'
    taken.add(slug)
    const label = (m: string) => m.replace(/^./, ch => ch.toUpperCase())
    rows.push({
      slug, name: x.name.slice(0, 80), hint: '', equipment: equipmentLabel(x),
      muscles: [...x.primaryMuscles, ...x.secondaryMuscles].map(label).join(', ').slice(0, 200),
      steps: cleanSteps(x.instructions), tip: '',
      primary: x.primaryMuscles, secondary: x.secondaryMuscles, category: x.category,
      level: x.level, mechanic: x.mechanic, force: x.force, images: x.images.slice(0, 10),
      source: 'free-exercise-db', source_id: x.id,
    })
  }
  return rows
}

const q = (s: string | null) => (s === null ? 'null' : "'" + s.replace(/'/g, "''") + "'")
const arr = (xs: string[]) => (xs.length ? 'array[' + xs.map(q).join(', ') + ']' : "'{}'") + '::text[]'

export function seedSql(rows: Row[]) {
  const values = rows.map(r =>
    `  (${q(r.slug)}, ${q(r.name)}, ${q(r.hint)}, ${q(r.muscles)}, ${q(r.equipment)}, ${arr(r.steps)}, ${q(r.tip)}, ` +
    `${arr(r.primary)}, ${arr(r.secondary)}, ${q(r.category)}, ${q(r.level)}, ${q(r.mechanic)}, ${q(r.force)}, ` +
    `${arr(r.images)}, ${q(r.source)}, ${q(r.source_id)})`)
  return `-- Generated by scripts/build-library.ts. Do not edit by hand.
-- ${rows.length} exercises: Split's hand-written set plus free-exercise-db (public domain, Unlicense).
-- Safe to re-run: existing library rows are updated in place, so programs and history keep their links.
insert into public.exercises
  (slug, name, hint, muscles, equipment, steps, tip, primary_muscles, secondary_muscles, category, level, mechanic, force, images, source, source_id)
values
${values.join(',\n')}
on conflict (slug) where owner_id is null do update set
  name = excluded.name, hint = excluded.hint, muscles = excluded.muscles, equipment = excluded.equipment,
  steps = excluded.steps, tip = excluded.tip, primary_muscles = excluded.primary_muscles,
  secondary_muscles = excluded.secondary_muscles, category = excluded.category, level = excluded.level,
  mechanic = excluded.mechanic, force = excluded.force, images = excluded.images,
  source = excluded.source, source_id = excluded.source_id;
`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = buildRows()
  writeFileSync(new URL('../supabase/migrations/0004_seed_library_full.sql', import.meta.url), seedSql(rows))
  console.log(`wrote 0004_seed_library_full.sql with ${rows.length} exercises`)
}
