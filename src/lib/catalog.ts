// Starter exercise library: stable slugs, names and the ids the original single-user app used.
// `npm run gen:seed` writes these (plus scripts/howto.ts) into supabase/migrations/0002_seed_library.sql.

export type CatalogItem = { slug: string; legacyIds: string[]; name: string; hint: string; equipment: string }

export const CATALOG: CatalogItem[] = [
  { slug: 'shoulder-press', legacyIds: ['d1-shoulder-press'], name: 'Shoulder press', hint: 'Machine or dumbbell', equipment: 'Machine' },
  { slug: 'cable-lateral-raise', legacyIds: ['d1-lat-raise'], name: 'Cable lateral raise', hint: '', equipment: 'Cable' },
  { slug: 'cable-front-raise', legacyIds: ['d1-front-raise'], name: 'Cable front raise', hint: '', equipment: 'Cable' },
  { slug: 'incline-dumbbell-curl', legacyIds: ['d1-incline-curl'], name: 'Incline dumbbell curl', hint: 'Biceps long head', equipment: 'Dumbbell' },
  { slug: 'dips', legacyIds: ['d1-dips'], name: 'Dips', hint: 'Weighted or assisted machine', equipment: 'Bodyweight' },
  { slug: 'reverse-ez-bar-curl', legacyIds: ['d1-reverse-curl'], name: 'Reverse-grip EZ bar curl', hint: 'Biceps, brachialis, forearms', equipment: 'EZ bar' },
  { slug: 'dumbbell-bench-press', legacyIds: ['d2-db-bench'], name: 'Dumbbell bench press', hint: '', equipment: 'Dumbbell' },
  { slug: 'chest-fly', legacyIds: ['d2-fly', 'd4-fly'], name: 'Chest fly', hint: 'Machine or cable', equipment: 'Machine' },
  { slug: 'incline-smith-press', legacyIds: ['d2-incline-smith'], name: 'Incline Smith machine press', hint: 'Upper chest', equipment: 'Smith machine' },
  { slug: 'triceps-pushdown', legacyIds: ['d2-pushdown'], name: 'Triceps pushdown', hint: 'Lateral head', equipment: 'Cable' },
  { slug: 'overhead-triceps-extension', legacyIds: ['d2-overhead-ext'], name: 'Overhead triceps extension', hint: 'Long head', equipment: 'Cable' },
  { slug: 'reverse-grip-pushdown', legacyIds: ['d2-reverse-pushdown'], name: 'Reverse-grip single-arm pushdown', hint: 'Medial head', equipment: 'Cable' },
  { slug: 'seated-cable-row', legacyIds: ['d3-cable-row'], name: 'Seated cable row', hint: '', equipment: 'Cable' },
  { slug: 'lat-pulldown', legacyIds: ['d3-pulldown'], name: 'Lat pulldown', hint: '', equipment: 'Cable' },
  { slug: 'reverse-pec-deck', legacyIds: ['d3-reverse-pec'], name: 'Reverse pec deck fly', hint: 'Rear delts', equipment: 'Machine' },
  { slug: 'cable-ez-bar-curl', legacyIds: ['d3-z-curl'], name: 'Cable curl, Z bar', hint: '', equipment: 'Cable' },
  { slug: 'rope-hammer-curl', legacyIds: ['d3-rope-hammer'], name: 'Rope hammer curl', hint: '', equipment: 'Cable' },
  { slug: 'bayesian-curl', legacyIds: ['d3-bayesian'], name: 'Face-away curl', hint: 'Bayesian', equipment: 'Cable' },
  { slug: 'incline-dumbbell-bench', legacyIds: ['d4-incline-db'], name: 'Incline dumbbell bench', hint: '', equipment: 'Dumbbell' },
  { slug: 'machine-chest-press', legacyIds: ['d4-machine-press'], name: 'Machine chest press', hint: 'Flat, heavy', equipment: 'Machine' },
  { slug: 'straight-arm-pulldown', legacyIds: ['d4-straight-arm'], name: 'Straight-arm cable pulldown', hint: 'Lats', equipment: 'Cable' },
  { slug: 'dumbbell-shrug', legacyIds: ['d4-shrugs'], name: 'Dumbbell shrug', hint: 'Upper traps', equipment: 'Dumbbell' },
  { slug: 'back-extension-45', legacyIds: ['d4-back-ext'], name: '45° back extension', hint: 'Lower back, glutes', equipment: 'Bench' },
  { slug: 'leg-press', legacyIds: ['d5-leg-press'], name: 'Leg press', hint: '', equipment: 'Machine' },
  { slug: 'seated-leg-curl', legacyIds: ['d5-leg-curl'], name: 'Seated leg curl', hint: '', equipment: 'Machine' },
  { slug: 'horizontal-calf-raise', legacyIds: ['d5-calf'], name: 'Horizontal calf raise', hint: '', equipment: 'Machine' },
  { slug: 'hip-adduction', legacyIds: ['d5-adduction'], name: 'Hip adduction', hint: '', equipment: 'Machine' },
  { slug: 'hip-abduction', legacyIds: ['d5-abduction'], name: 'Hip abduction', hint: '', equipment: 'Machine' },
  { slug: 'leg-extension', legacyIds: ['d5-leg-ext'], name: 'Leg extension', hint: '', equipment: 'Machine' },
]

export const LEGACY_TO_SLUG: Record<string, string> = Object.fromEntries(
  CATALOG.flatMap(c => c.legacyIds.map(id => [id, c.slug])),
)
