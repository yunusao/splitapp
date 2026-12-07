import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft } from 'lucide-react'
import { IC } from '../lib/icons'
import ExerciseDetail from '../components/ExerciseDetail'
import { getProgram, saveProgram, type SaveDay } from '../lib/api'
import { muscleList } from '../lib/library'
import { defaultTargets, targetLabel } from '../lib/logic'
import type { Exercise, ExerciseSummary, Unit } from '../lib/types'
import ExercisePicker from './ExercisePicker'
import Segmented from '../components/Segmented'

type EditEx = {
  key: string
  id?: string
  exercise: ExerciseSummary | Exercise
  sets: number
  rep_min: number
  rep_max: number
  increment: number
}
type EditDay = { key: string; id?: string; title: string; short: string; exercises: EditEx[] }

type Props = { uid: string; programId: string; unit: Unit; onDone: (saved: boolean) => void }

let n = 0
const key = () => `k${++n}`

const INCREMENTS = [1, 2.5, 5, 10]

export default function ProgramEditor({ uid, programId, unit, onDone }: Props) {
  const [name, setName] = useState('')
  const [days, setDays] = useState<EditDay[] | null>(null)
  const [initial, setInitial] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [howTo, setHowTo] = useState<string | null>(null)
  const [picker, setPicker] = useState<{ dayKey: string; replace?: string } | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    getProgram(programId).then(p => {
      const d: EditDay[] = p.program_days.map(day => ({
        key: key(), id: day.id, title: day.title, short: day.short_label,
        exercises: day.program_exercises.map(pe => ({
          key: key(), id: pe.id, exercise: pe.exercise, sets: pe.sets, rep_min: pe.rep_min, rep_max: pe.rep_max, increment: pe.increment,
        })),
      }))
      setName(p.name); setDays(d); setInitial(snapshot(p.name, d))
    }).catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [programId])

  const dirty = useMemo(() => days !== null && snapshot(name, days) !== initial, [name, days, initial])

  const updDay = (k: string, f: (d: EditDay) => EditDay) => setDays(ds => ds!.map(d => (d.key === k ? f(d) : d)))
  const updEx = (dk: string, ek: string, f: (e: EditEx) => EditEx) =>
    updDay(dk, d => ({ ...d, exercises: d.exercises.map(e => (e.key === ek ? f(e) : e)) }))
  const move = <T,>(xs: T[], i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= xs.length) return xs
    const c = [...xs]; [c[i], c[j]] = [c[j], c[i]]; return c
  }

  const addDay = () => {
    const k = key()
    setDays(ds => [...ds!, { key: k, title: `Day ${ds!.length + 1}`, short: `Day ${ds!.length + 1}`, exercises: [] }])
  }

  const onPick = (x: ExerciseSummary) => {
    if (!picker) return
    const { dayKey, replace } = picker
    if (replace) {
      // A swap is a new row, so the old exercise's history and in-progress sets don't carry over
      updDay(dayKey, d => ({ ...d, exercises: d.exercises.map(e => (e.key === replace ? { ...e, id: undefined, key: key(), exercise: x } : e)) }))
      setPicker(null)
    } else {
      updDay(dayKey, d => ({ ...d, exercises: [...d.exercises, { key: key(), exercise: x, ...defaultTargets(x) }] }))
    }
  }

  const save = async () => {
    if (!days) return
    if (!name.trim()) { setError('Give the program a name'); return }
    if (days.some(d => !d.title.trim())) { setError('Every day needs a name'); return }
    if (days.some(d => d.exercises.some(e => e.rep_min > e.rep_max))) { setError('A rep range has its low number above its high number'); return }
    setSaving(true); setError('')
    const payload: SaveDay[] = days.map(d => ({
      ...(d.id ? { id: d.id } : {}), title: d.title.trim().slice(0, 60),
      short: (d.short.trim() || d.title.trim()).slice(0, 12),
      exercises: d.exercises.map(e => ({
        ...(e.id ? { id: e.id } : {}), exercise_id: e.exercise.id, sets: e.sets, rep_min: e.rep_min, rep_max: e.rep_max, increment: e.increment,
      })),
    }))
    try { await saveProgram(programId, name.trim().slice(0, 80), payload); onDone(true) }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setSaving(false) }
  }

  if (error && !days) return <p className="error">{error}</p>
  if (!days) return <p className="note">Loading program…</p>

  const pickerDay = picker && days.find(d => d.key === picker.dayKey)
  const swapping = picker?.replace && pickerDay?.exercises.find(e => e.key === picker.replace)

  return (
    <>
      <div className="editbar">
        <button type="button" className="linkbtn" onClick={() => (dirty ? setLeaving(true) : onDone(false))}><ChevronLeft {...IC} />Programs</button>
        <button type="button" className="btn" onClick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
      </div>
      {leaving && (
        <div className="banner">
          <span>You have unsaved changes</span>
          <div className="banner-actions">
            <button type="button" className="linkbtn" onClick={save}>Save</button>
            <button type="button" className="linkbtn danger" onClick={() => onDone(false)}>Discard</button>
            <button type="button" className="linkbtn muted" onClick={() => setLeaving(false)}>Keep editing</button>
          </div>
        </div>
      )}
      <label className="flabel" htmlFor="prog-name">Program name</label>
      <input id="prog-name" className="text title" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}

      <div className="list" style={{ marginTop: 14 }}>
        {days.map((d, di) => (
          <section key={d.key} className="ex day">
            <div className="day-head">
              <span className="num">{di + 1}</span>
              <input className="text day-title" aria-label={`Day ${di + 1} name`} value={d.title} maxLength={60}
                onChange={e => updDay(d.key, x => ({ ...x, title: e.target.value }))} />
              <input className="text day-short" aria-label={`Day ${di + 1} short label`} value={d.short} maxLength={12} placeholder="Short"
                onChange={e => updDay(d.key, x => ({ ...x, short: e.target.value }))} />
            </div>
            <div className="day-tools">
              <button type="button" className="iconbtn" aria-label="Move day up" disabled={di === 0} onClick={() => setDays(ds => move(ds!, di, -1))}><ArrowUp {...IC} /></button>
              <button type="button" className="iconbtn" aria-label="Move day down" disabled={di === days.length - 1} onClick={() => setDays(ds => move(ds!, di, 1))}><ArrowDown {...IC} /></button>
              <span className="muted small">{d.exercises.length} exercise{d.exercises.length === 1 ? '' : 's'}</span>
              {days.length > 1 && (
                <button type="button" className={'linkbtn small' + (armed === d.key ? ' danger' : ' muted')}
                  onClick={() => (armed === d.key ? (setDays(ds => ds!.filter(x => x.key !== d.key)), setArmed(null)) : setArmed(d.key))}>
                  {armed === d.key ? 'Tap to remove day' : 'Remove day'}
                </button>
              )}
            </div>

            {d.exercises.length === 0 && <p className="note" style={{ margin: 0 }}>No exercises yet</p>}
            <ul className="edlist">
              {d.exercises.map((e, ei) => {
                const isOpen = open === e.key
                return (
                  <li key={e.key} className={isOpen ? 'open' : ''}>
                    <button type="button" className="edrow" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.key)}>
                      <span className="edrow-name">{e.exercise.name}</span>
                      <span className="edrow-meta">{targetLabel(e)} · +{e.increment} {unit}</span>
                    </button>
                    {isOpen && (
                      <div className="edpanel">
                        <div className="muted small">{muscleList(e.exercise.primary_muscles)} · {e.exercise.equipment}</div>
                        <div className="edgrid">
                          <span className="lbl">Sets</span>
                          <div className="stepper">
                            <button type="button" aria-label="Fewer sets" onClick={() => updEx(d.key, e.key, x => ({ ...x, sets: Math.max(1, x.sets - 1) }))}>−</button>
                            <output aria-live="polite">{e.sets}</output>
                            <button type="button" aria-label="More sets" onClick={() => updEx(d.key, e.key, x => ({ ...x, sets: Math.min(10, x.sets + 1) }))}>+</button>
                          </div>
                          <span className="lbl">Reps</span>
                          <div className="reprange">
                            <RepInput label="Lowest reps" value={e.rep_min} onChange={v => updEx(d.key, e.key, x => ({ ...x, rep_min: v, rep_max: Math.max(v, x.rep_max) }))} />
                            <span>to</span>
                            <RepInput label="Target reps" value={e.rep_max} onChange={v => updEx(d.key, e.key, x => ({ ...x, rep_max: v }))} />
                          </div>
                          <span className="lbl">Go up by</span>
                          <Segmented small label="Weight increase" value={e.increment}
                            options={INCREMENTS.map(v => ({ value: v, label: String(v) }))}
                            onChange={v => updEx(d.key, e.key, x => ({ ...x, increment: v }))} />
                        </div>
                        <p className="note" style={{ margin: 0 }}>Hit {e.rep_max} reps on every set and Split suggests adding {e.increment} {unit}.</p>
                        <div className="edactions">
                          <button type="button" className="iconbtn" aria-label="Move up" disabled={ei === 0} onClick={() => updDay(d.key, x => ({ ...x, exercises: move(x.exercises, ei, -1) }))}><ArrowUp {...IC} /></button>
                          <button type="button" className="iconbtn" aria-label="Move down" disabled={ei === d.exercises.length - 1} onClick={() => updDay(d.key, x => ({ ...x, exercises: move(x.exercises, ei, 1) }))}><ArrowDown {...IC} /></button>
                          {di > 0 && <button type="button" className="linkbtn small" onClick={() => moveToDay(di, di - 1, e.key)}>To day {di}</button>}
                          {di < days.length - 1 && <button type="button" className="linkbtn small" onClick={() => moveToDay(di, di + 1, e.key)}>To day {di + 2}</button>}
                          <span className="spacer" />
                          <button type="button" className="linkbtn small" onClick={() => setHowTo(howTo === e.key ? null : e.key)}>{howTo === e.key ? 'Hide how-to' : 'How-to'}</button>
                          <button type="button" className="linkbtn small" onClick={() => setPicker({ dayKey: d.key, replace: e.key })}>Swap</button>
                          <button type="button" className="linkbtn small danger" onClick={() => updDay(d.key, x => ({ ...x, exercises: x.exercises.filter(y => y.key !== e.key) }))}>Remove</button>
                        </div>
                        {howTo === e.key && <ExerciseDetail summary={e.exercise} full={'steps' in e.exercise ? e.exercise : undefined} />}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <button type="button" className="btn ghost wide" onClick={() => setPicker({ dayKey: d.key })}>+ Add exercises</button>
          </section>
        ))}
      </div>
      <button type="button" className="finish confirm" onClick={addDay} disabled={days.length >= 14}>+ Add a day</button>
      {dirty && (
        <div className="savebar">
          <button type="button" className="finish" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save program'}</button>
        </div>
      )}

      {picker && pickerDay && (
        <ExercisePicker uid={uid} mode="pick"
          title={swapping ? `Swap ${swapping.exercise.name}` : `Add to ${pickerDay.title}`}
          onPick={onPick} onClose={() => setPicker(null)} />
      )}
    </>
  )

  function moveToDay(from: number, to: number, ek: string) {
    setDays(ds => {
      const c = ds!.map(d => ({ ...d, exercises: [...d.exercises] }))
      const i = c[from].exercises.findIndex(x => x.key === ek)
      const [x] = c[from].exercises.splice(i, 1)
      c[to].exercises.push(x)
      return c
    })
  }
}

function RepInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  return (
    <input className="text rep" inputMode="numeric" aria-label={label} value={text}
      onFocus={e => e.currentTarget.select()}
      onChange={e => setText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
      onBlur={() => { const v = Math.min(100, Math.max(1, parseInt(text, 10) || value)); setText(String(v)); onChange(v) }} />
  )
}

function snapshot(name: string, days: EditDay[]) {
  return JSON.stringify([name, days.map(d => [d.id, d.title, d.short, d.exercises.map(e => [e.id, e.exercise.id, e.sets, e.rep_min, e.rep_max, e.increment])])])
}
