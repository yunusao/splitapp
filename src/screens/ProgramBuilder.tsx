import { useMemo, useState } from 'react'
import { ArrowUp, Check, ChevronLeft, Plus, X } from 'lucide-react'
import { IC } from '../lib/icons'
import ExerciseDetail from '../components/ExerciseDetail'
import { createProgram } from '../lib/api'
import { MUSCLE_GROUPS, filterLibrary, muscleList, useLibrary } from '../lib/library'
import { defaultTargets, targetLabel } from '../lib/logic'
import type { Template } from '../lib/templates'
import type { ExerciseSummary, Unit } from '../lib/types'
import ExercisePicker from './ExercisePicker'
import Sheet from '../components/Sheet'

type Pick = { x: ExerciseSummary; sets: number; rep_min: number; rep_max: number; increment: number }
type BDay = { key: string; title: string; short: string; muscles: string[]; picks: Pick[] }

type Props = {
  uid: string
  unit: Unit
  template: Template
  firstRun: boolean
  onCreated: (programId: string) => void
  onBack: () => void
}

let n = 0
const key = () => `d${++n}`
const BIG = new Set(['Chest', 'Back', 'Quads', 'Hamstrings'])
const SUGGEST_SHOWN = 5

/** Day-by-day program setup: the template gives the days and muscles, the user picks the exercises. */
export default function ProgramBuilder({ uid, unit, template, firstRun, onCreated, onBack }: Props) {
  const custom = template.id === 'custom'
  const { items } = useLibrary()
  const [name, setName] = useState(custom ? 'My split' : template.name)
  const [days, setDays] = useState<BDay[]>(() =>
    template.days.map(d => ({ key: key(), title: d.title, short: d.short, muscles: [...d.muscles], picks: [] })))
  // Custom splits start on a setup step; templates go straight to Day 1. The last step is the review.
  const [step, setStep] = useState(custom ? -1 : 0)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [detail, setDetail] = useState<ExerciseSummary | null>(null)
  const [picker, setPicker] = useState<{ group: string | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const bySlug = useMemo(() => new Map((items ?? []).map(x => [x.slug, x])), [items])
  const review = step === days.length
  const day = step >= 0 && step < days.length ? days[step] : null

  const updDay = (k: string, f: (d: BDay) => BDay) => setDays(ds => ds.map(d => (d.key === k ? f(d) : d)))
  const has = (d: BDay, id: string) => d.picks.some(p => p.x.id === id)
  const toggle = (d: BDay, x: ExerciseSummary) =>
    updDay(d.key, dd => (has(dd, x.id)
      ? { ...dd, picks: dd.picks.filter(p => p.x.id !== x.id) }
      : { ...dd, picks: [...dd.picks, { x, ...defaultTargets(x) }] }))

  /** Best exercises for a muscle group: Split's curated set and staples first. */
  const topFor = (group: string, count: number) =>
    items ? filterLibrary(items, { query: '', group, equipment: null, mineOnly: false }).slice(0, count) : []

  const applySuggested = (d: BDay, index: number) => {
    const tdays = template.days[index]
    let picks: Pick[] = []
    if (!custom && tdays && tdays.title === d.title) {
      picks = tdays.exercises.flatMap(e => {
        const x = bySlug.get(e.slug)
        return x ? [{ x, sets: e.sets ?? 3, rep_min: e.rep_min ?? 12, rep_max: e.rep_max ?? 12, increment: e.increment ?? 5 }] : []
      })
    } else {
      const seen = new Set<string>()
      for (const g of d.muscles) {
        for (const x of topFor(g, 6)) {
          if (seen.has(x.id)) continue
          seen.add(x.id); picks.push({ x, ...defaultTargets(x) })
          if (picks.filter(p => muscleGroupOf(p.x) === g).length >= (BIG.has(g) ? 2 : 1)) break
        }
      }
    }
    updDay(d.key, dd => ({ ...dd, picks: [...dd.picks, ...picks.filter(p => !has(dd, p.x.id))] }))
  }

  const create = async () => {
    if (!name.trim()) { setError('Give the program a name'); return }
    setBusy(true); setError('')
    try {
      const id = await createProgram(name.trim().slice(0, 80), days.map(d => ({
        title: d.title.trim().slice(0, 60) || 'Day', short: (d.short.trim() || d.title.trim()).slice(0, 12),
        exercises: d.picks.map(p => ({ exercise_id: p.x.id, sets: p.sets, rep_min: p.rep_min, rep_max: p.rep_max, increment: p.increment })),
      })), firstRun)
      onCreated(id)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }

  const go = (to: number) => { setStep(to); setExpanded(null); window.scrollTo({ top: 0 }) }
  const total = days.reduce((a, d) => a + d.picks.length, 0)

  return (
    <>
      <div className="builder-head">
        <button type="button" className="linkbtn" onClick={() => (step <= (custom ? -1 : 0) ? onBack() : go(step - 1))}><ChevronLeft {...IC} />Back</button>
        <div className="steps-dots" aria-label={review ? 'Review' : step < 0 ? 'Set up days' : `Day ${step + 1} of ${days.length}`}>
          {custom && <span className={step === -1 ? 'on' : step > -1 ? 'done' : ''} />}
          {days.map((d, i) => <span key={d.key} className={i === step ? 'on' : i < step || (review) ? 'done' : ''} />)}
          <span className={review ? 'on' : ''} />
        </div>
        <span className="muted small">{template.name}</span>
      </div>

      {/* ---------- Custom split: set up the days ---------- */}
      {step === -1 && (
        <>
          <header>
            <h1>Set up your days</h1>
            <p className="sub">Name each training day and choose what it hits. You'll pick exercises next.</p>
          </header>
          <div className="list">
            {days.map((d, i) => (
              <section key={d.key} className="ex">
                <div className="day-head two">
                  <span className="num">{i + 1}</span>
                  <input className="text day-title" aria-label={`Day ${i + 1} name`} value={d.title} maxLength={60}
                    onChange={e => updDay(d.key, x => ({ ...x, title: e.target.value, short: e.target.value.slice(0, 12) }))} />
                </div>
                <MuscleChips value={d.muscles} onChange={m => updDay(d.key, x => ({ ...x, muscles: m }))} />
                {days.length > 1 && (
                  <button type="button" className="linkbtn small muted left" onClick={() => setDays(ds => ds.filter(x => x.key !== d.key))}>Remove day</button>
                )}
              </section>
            ))}
          </div>
          {days.length < 7 && (
            <button type="button" className="finish confirm" onClick={() => setDays(ds => [...ds, { key: key(), title: `Day ${ds.length + 1}`, short: `Day ${ds.length + 1}`, muscles: [], picks: [] }])}>+ Add a day</button>
          )}
          <button type="button" className="finish" onClick={() => go(0)}>Next: pick exercises</button>
        </>
      )}

      {/* ---------- One day ---------- */}
      {day && (
        <>
          <header>
            <div className="eyebrow">Day {step + 1} of {days.length}</div>
            <input className="text title plain" aria-label="Day name" value={day.title} maxLength={60}
              onChange={e => updDay(day.key, x => ({ ...x, title: e.target.value, short: x.short === x.title.slice(0, 12) ? e.target.value.slice(0, 12) : x.short }))} />
          </header>
          <div className="flabel">Trains</div>
          <MuscleChips value={day.muscles} onChange={m => updDay(day.key, x => ({ ...x, muscles: m }))} />

          <section className="ex picks">
            <div className="hhead">
              <div className="hdate">Your picks <span className="count">{day.picks.length}</span></div>
              {day.picks.length > 0
                ? <button type="button" className="linkbtn small muted" onClick={() => updDay(day.key, x => ({ ...x, picks: [] }))}>Clear</button>
                : <button type="button" className="linkbtn small" disabled={!items || day.muscles.length === 0 && custom} onClick={() => applySuggested(day, step)}>Use suggested picks</button>}
            </div>
            {day.picks.length === 0 && <p className="note" style={{ margin: 0 }}>Tap + on the exercises below to add them to this day</p>}
            <ol className="picklist">
              {day.picks.map((p, i) => (
                <li key={p.x.id}>
                  <span className="pick-n">{i + 1}</span>
                  <span className="pick-name">{p.x.name}<em>{targetLabel(p)}</em></span>
                  <button type="button" className="iconbtn" aria-label={`Move ${p.x.name} up`} disabled={i === 0}
                    onClick={() => updDay(day.key, x => ({ ...x, picks: swap(x.picks, i, i - 1) }))}><ArrowUp {...IC} /></button>
                  <button type="button" className="iconbtn" aria-label={`Remove ${p.x.name}`} onClick={() => toggle(day, p.x)}><X {...IC} /></button>
                </li>
              ))}
            </ol>
          </section>

          {!items && <p className="note">Loading exercises…</p>}
          {items && day.muscles.map(g => {
            const count = day.picks.filter(p => muscleGroupOf(p.x) === g).length
            const open = expanded === g
            const list = topFor(g, open ? 12 : SUGGEST_SHOWN)
            return (
              <section key={g} className="musc-section">
                <div className="musc-head">
                  <h2>{g}</h2>
                  <span className={'pill' + (count ? '' : ' empty')}>{count ? `${count} picked` : 'None yet'}</span>
                </div>
                <ul className="exlist">
                  {list.map(x => (
                    <li key={x.id}>
                      <button type="button" className="exrow" onClick={() => setDetail(x)}>
                        <span className="exrow-name">{x.name}</span>
                        <span className="exrow-meta">{muscleList(x.primary_muscles)} · {x.equipment}</span>
                      </button>
                      <button type="button" className={'addbtn' + (has(day, x.id) ? ' done' : '')} aria-pressed={has(day, x.id)}
                        aria-label={`${has(day, x.id) ? 'Remove' : 'Add'} ${x.name}`} onClick={() => toggle(day, x)}>
                        {has(day, x.id) ? <Check {...IC} /> : <Plus {...IC} />}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="musc-more">
                  <button type="button" className="linkbtn small" onClick={() => setExpanded(open ? null : g)}>{open ? 'Fewer' : 'More ideas'}</button>
                  <button type="button" className="linkbtn small" onClick={() => setPicker({ group: g })}>All {g.toLowerCase()} exercises</button>
                </div>
              </section>
            )
          })}
          {items && day.muscles.length === 0 && (
            <div className="empty">Choose what this day trains above to see suggestions, or search the whole library</div>
          )}
          <button type="button" className="btn ghost wide" onClick={() => setPicker({ group: null })}>Search all exercises</button>

          <div className="builder-next">
            <button type="button" className="finish" onClick={() => go(step + 1)}>
              {step + 1 < days.length ? `Next: ${days[step + 1].title}` : 'Review program'}
            </button>
          </div>
        </>
      )}

      {/* ---------- Review ---------- */}
      {review && (
        <>
          <header>
            <h1>Review</h1>
            <p className="sub">{days.length} days, {total} exercises. Sets and reps start at sensible defaults; change them any time in the editor.</p>
          </header>
          <label className="flabel" htmlFor="new-prog-name">Program name</label>
          <input id="new-prog-name" className="text title" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
          <div className="list" style={{ marginTop: 14 }}>
            {days.map((d, i) => (
              <section key={d.key} className="ex">
                <div className="hhead">
                  <div>
                    <div className="hdate">{d.title}</div>
                    <div className="hday">{d.muscles.join(', ') || 'No focus set'}</div>
                  </div>
                  <button type="button" className="linkbtn small" onClick={() => go(i)}>Edit</button>
                </div>
                {d.picks.length === 0
                  ? <p className="warn">No exercises yet</p>
                  : <ul className="hlist">{d.picks.map(p => <li key={p.x.id}><span>{p.x.name}</span><span className="hsets">{targetLabel(p)} · +{p.increment} {unit}</span></li>)}</ul>}
              </section>
            ))}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="finish" onClick={create} disabled={busy}>{busy ? 'Creating…' : firstRun ? 'Create and start training' : 'Create program'}</button>
        </>
      )}

      {detail && day && (
        <Sheet label={detail.name} onClose={() => setDetail(null)}>{close => (<>
          <div className="sheet-head" data-grab>
            <h2>{detail.name}</h2>
            <button type="button" className="linkbtn" onClick={close}>Done</button>
          </div>
          <div className="sheet-body">
            <ExerciseDetail summary={detail} />
            <div className="row-actions">
              <button type="button" className={'btn' + (has(day, detail.id) ? ' ghost danger' : '')} onClick={() => { toggle(day, detail); close() }}>
                {has(day, detail.id) ? `Remove from ${day.title}` : `Add to ${day.title}`}
              </button>
            </div>
          </div>
        </>)}</Sheet>
      )}

      {picker && day && (
        <ExercisePicker uid={uid} mode="pick" title={`Add to ${day.title}`} initialGroup={picker.group}
          selectedIds={day.picks.map(p => p.x.id)}
          onPick={x => { if (!has(day, x.id)) toggle(day, x) }} onClose={() => setPicker(null)} />
      )}
    </>
  )
}

function MuscleChips({ value, onChange }: { value: string[]; onChange: (m: string[]) => void }) {
  return (
    <div className="chips wrapped" role="group" aria-label="Muscles this day trains">
      {MUSCLE_GROUPS.map(g => (
        <button key={g.label} type="button" className="chip small" aria-pressed={value.includes(g.label)}
          onClick={() => onChange(value.includes(g.label) ? value.filter(x => x !== g.label) : [...value, g.label])}>{g.label}</button>
      ))}
    </div>
  )
}

/** The filter group an exercise's main muscle belongs to (e.g. lats → Back). */
function muscleGroupOf(x: ExerciseSummary) {
  return MUSCLE_GROUPS.find(g => x.primary_muscles.some(m => g.muscles.includes(m)))?.label ?? null
}

function swap<T>(xs: T[], i: number, j: number) {
  if (j < 0 || j >= xs.length) return xs
  const c = [...xs]; [c[i], c[j]] = [c[j], c[i]]; return c
}
