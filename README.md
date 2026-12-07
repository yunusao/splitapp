# Split

A workout log for any training split. People sign in with Google or Microsoft, log weight and reps for every set, and get told when to go heavier. Built with React + TypeScript + Vite, Supabase (auth + Postgres), and deployed as an installable PWA.

**Status:** Phase 2 of 4 done (accounts, programs, exercise library). Next: Phase 3, logging upgrades.

## What works now
- Google sign-in (Microsoft ready, hidden until configured), with every user's data private to them (Postgres row-level security)
- First sign-in: pick a template (Push/Pull/Legs, Upper/Lower, Full Body, Five-Day Split) or start from scratch
- Several programs per user: create, edit, duplicate, delete, and switch the active one
- Program editor: days and exercises, sets, rep ranges, weight increments, reorder, move between days, swap
- 740-exercise library with photos, muscle and equipment filters, and search; custom exercises
- Log weight and reps per set. The weight carries down to the next set, and in-progress sets survive a reload.
- "Last time" beside every exercise, with the suggested weight pre-filled as a hint
- Move-up rule: hit the top of the rep range on every set, and the next session suggests the weight plus that exercise's increment
- Exercise info (muscles, steps, tip, demo link) for every exercise
- History, a progress chart per exercise, and lb/kg units
- Import from the old single-user app, data export, and account deletion

## Getting started
See **[SETUP.md](SETUP.md)** for Supabase, Google, Microsoft and Vercel setup.

```bash
cp .env.example .env.local   # add your Supabase URL + publishable key
npm install
npm run dev
```

## Scripts
| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run build` | Typecheck and production build |
| `npm run test:db` | Runs the migrations in a local Postgres and checks the access rules |
| `npm run gen:library` | Regenerates `0004_seed_library_full.sql` from Split's exercises + the free-exercise-db dataset |

## Layout
```
supabase/migrations/   0001_init.sql · 0002_seed_library.sql · 0003_programs_and_library.sql · 0004_seed_library_full.sql
scripts/               build-library.ts (library seed generator), data/free-exercise-db.json
supabase/tests/        database tests
src/lib/               supabase client, api, workout logic, templates, old-app import
src/screens/           SignIn, TemplatePicker, Workout, History, Programs, ProgramEditor, ExercisePicker, CustomExerciseForm, Account
```

## Data model
`profiles` · `exercises` (shared library + custom) · `programs` → `program_days` → `program_exercises` (sets, rep range, increment) · `workouts` → `workout_sets`. Every user-owned row has `owner_id`, and access rules limit each user to their own rows.

## Credits
Exercise photos and most instructions come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain, Unlicense), pinned to one commit.
