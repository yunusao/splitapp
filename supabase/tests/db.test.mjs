// Runs the migrations in an embedded Postgres (PGlite) with a stand-in for Supabase auth, then checks access rules.
// npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
const M = new URL('../migrations/', import.meta.url).pathname
const db = new PGlite()
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } else console.log('ok  ', m) }
// Minimal stand-in for Supabase's auth schema and roles
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant usage on schema public to authenticated, anon;
`)
await db.exec(readFileSync(M + '0001_init.sql', 'utf8'))
await db.exec(readFileSync(M + '0002_seed_library.sql', 'utf8'))
await db.exec(readFileSync(M + '0002_seed_library.sql', 'utf8')) // idempotent
await db.exec(readFileSync(M + '0003_programs_and_library.sql', 'utf8'))
await db.exec(readFileSync(M + '0004_seed_library_full.sql', 'utf8'))
await db.exec(readFileSync(M + '0004_seed_library_full.sql', 'utf8')) // idempotent
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222'
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}','yunus@example.com','{"full_name":"Yunus A"}'), ('${B}','b@example.com','{}')`)
ok((await db.query(`select count(*)::int c from public.profiles`)).rows[0].c === 2, 'profiles created by signup trigger')
ok((await db.query(`select display_name from public.profiles where id='${A}'`)).rows[0].display_name === 'Yunus A', 'display name from Google/Microsoft metadata')
ok((await db.query(`select count(*)::int c from public.exercises`)).rows[0].c === 740, 'full library seeded (740) and seed is re-runnable')
ok((await db.query(`select count(*)::int c from public.exercises where source = 'split'`)).rows[0].c === 29, 'hand-written exercises kept and marked')
ok((await db.query(`select count(*)::int c from public.exercises where cardinality(primary_muscles) = 0`)).rows[0].c === 0, 'every library exercise has a primary muscle')

const as = async (uid, sql, params) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid}', false); set role authenticated;`)
  try { return await db.query(sql, params) } finally { await db.exec('reset role') }
}
const days = JSON.stringify([
  { title: 'Shoulders & Arms', short: 'Sh/Arm', exercises: [{ slug: 'shoulder-press' }, { slug: 'dips', rep_min: 8, rep_max: 12 }] },
  { title: 'Legs', short: 'Legs', exercises: [{ slug: 'leg-press' }] },
])
const pA = (await as(A, `select public.create_program($1, $2::jsonb) id`, ['Five-Day Split', days])).rows[0].id
ok(!!pA, 'create_program works for user A')
const tree = (await as(A, `select d.title, count(pe.*)::int n from program_days d left join program_exercises pe on pe.day_id=d.id group by d.title, d.position order by d.position`)).rows
ok(tree.length === 2 && tree[0].n === 2, 'days and exercises created in order')
await as(A, `select public.create_program('Second', $1::jsonb)`, [days])
ok((await as(A, `select count(*)::int c from programs where is_active`)).rows[0].c === 1, 'only one active program per user')

const dayA = (await as(A, `select d.id from program_days d join programs p on p.id=d.program_id where p.is_active order by position limit 1`)).rows[0].id
const exId = (await as(A, `select id from exercises where slug='shoulder-press'`)).rows[0].id
const payload = (key) => JSON.stringify({ day_id: dayA, day_title: 'Shoulders & Arms', import_key: key, performed_at: '2026-09-30T12:00:00Z',
  sets: [0,1,2].map(i => ({ exercise_id: exId, exercise_name: 'Shoulder press', position: 0, set_index: i, weight: '55', reps: '12', unit: 'lb' })) })
const w1 = (await as(A, `select public.log_workout($1::jsonb) id`, [payload('legacy:1')])).rows[0].id
const w2 = (await as(A, `select public.log_workout($1::jsonb) id`, [payload('legacy:1')])).rows[0].id
ok(!!w1 && w2 === null, 'log_workout saves, and re-importing the same key is skipped')
ok((await as(A, `select count(*)::int c from workout_sets`)).rows[0].c === 3, 'sets saved')

// Isolation: B sees none of A's data and cannot write into it
ok((await as(B, `select count(*)::int c from workouts`)).rows[0].c === 0, 'user B cannot read A\'s workouts')
ok((await as(B, `select count(*)::int c from programs`)).rows[0].c === 0, 'user B cannot read A\'s programs')
ok((await as(B, `select count(*)::int c from exercises`)).rows[0].c === 740, 'user B reads the shared library')
let threw = false
try { await as(B, `insert into workout_sets (workout_id, exercise_name, position, set_index) values ($1,'x',0,0)`, [w1]) } catch { threw = true }
ok(threw, 'user B cannot attach sets to A\'s workout')
threw = false
try { await as(B, `select public.log_workout($1::jsonb)`, [payload('b:1')]) } catch { threw = true }
ok(threw, 'user B cannot log a workout against A\'s program day')
const upd = await as(B, `update exercises set name='hacked' where slug='leg-press'`)
ok(upd.affectedRows === 0, 'users cannot edit the shared library')
threw = false
try { await as(B, `insert into exercises (name, slug) values ('fake', 'leg-press-2')`) } catch { threw = true }
ok(threw, 'users cannot add library rows')
await as(B, `insert into exercises (name, owner_id) values ('My curl', '${B}')`)
ok((await as(A, `select count(*)::int c from exercises where name='My curl'`)).rows[0].c === 0, 'custom exercises are private')

// anon gets nothing
await db.exec(`set role anon`)
threw = false; try { await db.query(`select * from workouts`) } catch { threw = true }
await db.exec('reset role')
ok(threw, 'signed-out visitors have no table access')

// ---------- Phase 2: programs ----------
const prog = async (uid, id) => (await as(uid, `select d.id, d.position, d.title, coalesce(json_agg(json_build_object('id', pe.id, 'ex', pe.exercise_id, 'pos', pe.position, 'sets', pe.sets, 'rmin', pe.rep_min, 'rmax', pe.rep_max) order by pe.position) filter (where pe.id is not null), '[]') ex from program_days d left join program_exercises pe on pe.day_id = d.id where d.program_id = $1 group by d.id order by d.position`, [id])).rows
const progs = (await as(A, `select id, name, is_active from programs order by created_at`)).rows
const [p1, p2] = progs
await as(A, `select public.set_active_program($1)`, [p1.id])
const act = (await as(A, `select id from programs where is_active`)).rows
ok(act.length === 1 && act[0].id === p1.id, 'set_active_program switches the active program')
threw = false; try { await as(B, `select public.set_active_program($1)`, [p1.id]) } catch { threw = true }
ok(threw, "user B cannot activate A's program")

let before = await prog(A, p1.id)
const exIds = Object.fromEntries((await as(A, `select slug, id from exercises where slug in ('leg-extension','barbell-squat','seated-cable-row')`)).rows.map(r => [r.slug, r.id]))
// Edit: rename, reorder days (Legs first), move Dips from day 0 to Legs, change rep range, add a new exercise, add a new day
const d0 = before[0], d1 = before[1]
const dips = d0.ex.find(e => e.pos === 1)
const edited = [
  { id: d1.id, title: 'Legs', short: 'Legs', exercises: [
    ...d1.ex.map(e => ({ id: e.id, exercise_id: e.ex, sets: e.sets, rep_min: e.rmin, rep_max: e.rmax })),
    { id: dips.id, exercise_id: dips.ex, sets: 4, rep_min: 6, rep_max: 10 },
    { exercise_id: exIds['barbell-squat'], sets: 5, rep_min: 5, rep_max: 5 },
  ] },
  { id: d0.id, title: 'Shoulders & Arms', short: 'Sh/Arm', exercises: d0.ex.filter(e => e.id !== dips.id).map(e => ({ id: e.id, exercise_id: e.ex })) },
  { title: 'Back', short: 'Back', exercises: [{ exercise_id: exIds['seated-cable-row'], rep_min: 8, rep_max: 12 }] },
]
await as(A, `select public.save_program($1, $2, $3::jsonb)`, [p1.id, 'Renamed', JSON.stringify(edited)])
let after = await prog(A, p1.id)
ok((await as(A, `select name from programs where id = $1`, [p1.id])).rows[0].name === 'Renamed', 'save_program renames')
ok(after.map(d => d.title).join('|') === 'Legs|Shoulders & Arms|Back', 'save_program reorders and adds days')
const movedDips = after[0].ex.find(e => e.id === dips.id)
ok(movedDips && movedDips.sets === 4 && movedDips.rmin === 6 && movedDips.rmax === 10, 'exercise moved between days keeps its id and gets new targets')
ok(after[0].ex.length === 3 && after[1].ex.length === 1 && after[2].ex.length === 1, 'exercise counts per day are right')
ok(after[0].id === d1.id && after[1].id === d0.id, 'existing days keep their ids')
// Remove a day and an exercise
await as(A, `select public.save_program($1, $2, $3::jsonb)`, [p1.id, 'Renamed', JSON.stringify([
  { id: after[0].id, title: 'Legs', exercises: after[0].ex.slice(1).map(e => ({ id: e.id, exercise_id: e.ex })) },
])])
after = await prog(A, p1.id)
ok(after.length === 1 && after[0].ex.length === 2, 'save_program deletes days and exercises left out')
threw = false; try { await as(A, `select public.save_program($1, 'x', '[]'::jsonb)`, [p1.id]) } catch { threw = true }
ok(threw, 'a program must keep at least one day')
threw = false; try { await as(B, `select public.save_program($1, 'hacked', $2::jsonb)`, [p1.id, JSON.stringify([{ title: 'x', exercises: [] }])]) } catch { threw = true }
ok(threw && (await as(A, `select name from programs where id = $1`, [p1.id])).rows[0].name === 'Renamed', "user B cannot edit A's program")
const p2days = await prog(A, p2.id)
threw = false; try { await as(A, `select public.save_program($1, 'x', $2::jsonb)`, [p1.id, JSON.stringify([{ id: p2days[0].id, title: 'stolen', exercises: [] }])]) } catch { threw = true }
ok(threw, "save_program won't pull in a day from another program")
// Custom exercises
await as(A, `insert into exercises (owner_id, name, primary_muscles, equipment) values ($1, 'Landmine press', array['shoulders'], 'Barbell')`, [A])
const custom = (await as(A, `select id, source from exercises where name = 'Landmine press'`)).rows[0]
ok(custom.source === 'custom', 'custom exercises are created as custom')
threw = false; try { await as(A, `insert into exercises (owner_id, name, source) values ($1, 'Fake', 'split')`, [A]) } catch { threw = true }
ok(threw, 'users cannot mark their exercises as library exercises')
threw = false; try { await as(A, `insert into exercises (owner_id, name, primary_muscles) values ($1, 'Bad', array['wings'])`, [A]) } catch { threw = true }
ok(threw, 'unknown muscle names are rejected')
await as(A, `select public.save_program($1, 'Renamed', $2::jsonb)`, [p1.id, JSON.stringify([{ title: 'Day', exercises: [{ exercise_id: custom.id }] }])])
threw = false; try { await as(B, `select public.save_program($1, 'Mine', $2::jsonb)`, [(await as(B, `select public.create_program('B prog', $1::jsonb) id`, [JSON.stringify([{ title: 'Day', exercises: [{ slug: 'leg-press' }] }])])).rows[0].id, JSON.stringify([{ title: 'Day', exercises: [{ exercise_id: custom.id }] }])]) } catch { threw = true }
ok(threw, "user B cannot put A's custom exercise in their program")

threw = false; try { await as(A, `delete from exercises where id = $1`, [custom.id]) } catch { threw = true }
ok(threw, 'a custom exercise used in a program cannot be deleted on its own')

// Delete account cascades
await as(A, `select public.delete_my_account()`)
const left = (await db.query(`select (select count(*) from workouts where owner_id='${A}')::int w, (select count(*) from programs where owner_id='${A}')::int p, (select count(*) from exercises where owner_id='${A}')::int e, (select count(*) from profiles where id='${A}')::int pr, (select count(*) from programs where owner_id='${B}')::int bp`)).rows[0]
ok(left.w === 0 && left.p === 0 && left.e === 0 && left.pr === 0, 'delete_my_account removes all of the user\'s data, custom exercises included')
ok(left.bp === 1, "deleting one account leaves other users' data alone")
