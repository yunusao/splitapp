import { useMemo, useRef, useState } from 'react'
import Sets from '../components/Sets'
import { Info } from 'lucide-react'
import { IC } from '../lib/icons'
import { tick } from '../lib/physics'
import type { AppData } from '../App'
import { logWorkout } from '../lib/api'
import { useDraft } from '../lib/draft'
import { dismissDeviceLegacy, importLegacy, readDeviceLegacy } from '../lib/legacy'
import {
  blankSets, draftHitTarget, fmtShortDate, isEmpty, lastSession, suggestedWeight, targetLabel, toNum,
  type LastSession,
} from '../lib/logic'
import type { NewWorkout, ProgramExercise, SetEntry, Unit } from '../lib/types'
import ExerciseDetail from '../components/ExerciseDetail'

type Props = {
  uid: string
  data: AppData
  onSaved: () => Promise<void>
  onImported: () => Promise<void>
  onProgress: (exerciseId: string) => void
  onEditProgram: () => void
}

export default function WorkoutScreen({ uid, data, onSaved, onImported, onProgress, onEditProgram }: Props) {
  const { program, workouts, profile } = data
  const days = program.program_days
  const [draft, setDraft] = useDraft(uid)
  const [msg, setMsg] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  // Day shown: the one picked, else the day after the last logged one.
  const dayIndex = useMemo(() => {
    const picked = days.findIndex(d => d.id === draft.dayId)
    if (picked >= 0) return picked
    const lastDay = workouts.find(w => w.day_id && days.some(d => d.id === w.day_id))?.day_id
    const i = days.findIndex(d => d.id === lastDay)
    return i >= 0 ? (i + 1) % days.length : 0
  }, [days, draft.dayId, workouts])
  const day = days[dayIndex]

  const setEntries = (peId: string, sets: SetEntry[]) =>
    setDraft(d => ({ ...d, sets: { ...d.sets, [peId]: sets } }))

  const finish = async () => {
    if (!confirming) {
      setConfirming(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setConfirming(false), 4000)
      return
    }
    setConfirming(false)
    const sets: NewWorkout['sets'] = []
    for (const pe of day.program_exercises) {
      ;(draft.sets[pe.id] ?? []).forEach((s, set_index) => {
        const weight = toNum(s.w), reps = s.r ? parseInt(s.r, 10) : null
        if (weight === null && reps === null) return
        sets.push({ exercise_id: pe.exercise.id, exercise_name: pe.exercise.name, position: pe.position, set_index, weight, reps, unit: profile.unit })
      })
    }
    if (!sets.length) { setMsg('Log at least one set before finishing'); return }
    setSaving(true); setMsg('')
    try {
      await logWorkout({ program_id: program.id, day_id: day.id, day_title: day.title, sets })
      const next = days[(dayIndex + 1) % days.length]
      const remaining = { ...draft.sets }
      for (const pe of day.program_exercises) delete remaining[pe.id]
      setDraft({ dayId: next.id, sets: remaining })
      await onSaved()
      window.scrollTo({ top: 0 })
      const n = new Set(sets.map(s => s.exercise_id)).size
      tick()
      setMsg(`Saved ${n} exercise${n > 1 ? 's' : ''}. Up next: ${next.title}.`)
    } catch (e) {
      setMsg(`Couldn't save. Your sets are still here, so try again when you're back online. (${e instanceof Error ? e.message : e})`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <header>
        <div className="brand small">Split</div>
        <h1>{program.name}</h1>
      </header>
      <LegacyBanner uid={uid} data={data} onImported={onImported} />
      <div className={'tabs' + (days.length > 5 ? ' many' : '')} role="tablist" style={days.length <= 5 ? { gridTemplateColumns: `repeat(${days.length}, 1fr)` } : undefined}>
        {days.map((d, i) => (
          <button key={d.id} type="button" role="tab" className="tab" aria-selected={i === dayIndex}
            onClick={() => { setMsg(''); setDraft(x => ({ ...x, dayId: d.id })) }}>
            Day {i + 1}<small>{d.short_label}</small>
          </button>
        ))}
      </div>
      <div className="dayhead">
        <h2>Day {dayIndex + 1} · {day.title}</h2>
        <button type="button" className="linkbtn small" onClick={onEditProgram}>Edit</button>
      </div>
      {day.program_exercises.length === 0 && (
        <div className="empty">This day has no exercises yet. <button type="button" className="linkbtn" onClick={onEditProgram}>Add some in the program editor</button></div>
      )}
      <div className="list">
        {day.program_exercises.map((pe, i) => (
          <ExerciseCard key={pe.id} n={i + 1} pe={pe} unit={profile.unit}
            sets={draft.sets[pe.id]} last={lastSession(workouts, pe)}
            onChange={s => setEntries(pe.id, s)} onProgress={() => onProgress(pe.exercise.id)} />
        ))}
      </div>
      {day.program_exercises.length > 0 && <button type="button" className={'finish' + (confirming ? ' confirm' : '')} onClick={finish} disabled={saving}>
        {saving ? 'Saving…' : confirming ? 'Tap again to save' : 'Finish workout'}
      </button>}
      <p className="status" role="status">{msg}</p>
    </>
  )
}

function ExerciseCard({ n, pe, unit, sets: saved, last, onChange, onProgress }: {
  n: number; pe: ProgramExercise; unit: Unit; sets: SetEntry[] | undefined; last: LastSession | null
  onChange: (s: SetEntry[]) => void; onProgress: () => void
}) {
  const [open, setOpen] = useState(false)
  const ex = pe.exercise
  const sets = saved && saved.length >= pe.sets ? saved : [...(saved ?? []), ...blankSets(pe.sets - (saved?.length ?? 0))]
  const suggestion = suggestedWeight(last, pe)
  const hitNow = draftHitTarget(sets, pe)

  const setField = (k: number, key: keyof SetEntry, v: string) => {
    const next = sets.map(s => ({ ...s }))
    next[k][key] = v
    // After logging reps, carry this set's weight down to the next empty set
    if (key === 'r' && v && next[k + 1] && !next[k + 1].w && next[k].w) next[k + 1].w = next[k].w
    onChange(next)
  }

  return (
    <section className="ex">
      <div className="top">
        <div className="num">{n}</div>
        <div className="name">{ex.name}{ex.hint && <span>{ex.hint}</span>}</div>
        <div className="target">{targetLabel(pe)}</div>
        <button type="button" className="info" aria-expanded={open} aria-label={`How to do ${ex.name}`} onClick={() => setOpen(o => !o)}><Info {...IC} /></button>
      </div>
      {open && <div className="how"><ExerciseDetail summary={ex} full={ex} /></div>}
      <div className="last">
        <span className="lbl">Last</span>
        <span className="lastval">{last ? <><Sets sets={last.sets} unit={last.sets[0]?.unit} /> <em>· {fmtShortDate(last.date)}</em></> : 'First time. Log your starting weight.'}</span>
        <button type="button" className="linkbtn small" onClick={onProgress}>Progress</button>
      </div>
      <div className="grid">
        <div />
        <div className="lbl c">Weight</div>
        <div className="lbl c">Reps</div>
        {sets.map((st, k) => (
          <SetRow key={k} k={k} st={st} name={ex.name} id={pe.id} unit={unit}
            weightHint={suggestion} repsHint={String(pe.rep_max)} done={(parseInt(st.r, 10) || 0) >= pe.rep_max} setField={setField} />
        ))}
      </div>
      {hitNow ? (
        <div className="up">You hit {targetLabel(pe)}. Go up {pe.increment} {unit} next session.</div>
      ) : isEmpty(saved) && last?.hit && suggestion ? (
        <div className="up">You hit {targetLabel(pe)} last time. Try {suggestion} {unit} today.</div>
      ) : null}
    </section>
  )
}

function SetRow({ k, st, name, id, unit, weightHint, repsHint, done, setField }: {
  k: number; st: SetEntry; name: string; id: string; unit: Unit; weightHint: string; repsHint: string; done: boolean
  setField: (k: number, key: keyof SetEntry, v: string) => void
}) {
  return (
    <>
      <div className={'lbl' + (done ? ' done' : '')}>Set {k + 1}</div>
      <NumField id={`w-${id}-${k}`} value={st.w} unit={unit} hint={weightHint} label={`${name} set ${k + 1} weight`} onChange={v => setField(k, 'w', v)} />
      <NumField id={`r-${id}-${k}`} value={st.r} unit="" hint={repsHint} label={`${name} set ${k + 1} reps`} integer onChange={v => setField(k, 'r', v)} />
    </>
  )
}

function NumField({ id, value, unit, hint, label, onChange, integer }: {
  id: string; value: string; unit: string; hint: string; label: string; onChange: (v: string) => void; integer?: boolean
}) {
  return (
    <div className="field">
      <input id={id} value={value} inputMode={integer ? 'numeric' : 'decimal'} placeholder={hint || '—'} aria-label={label}
        onFocus={e => e.currentTarget.select()}
        onChange={e => onChange(e.target.value.replace(integer ? /[^0-9]/g : /[^0-9.]/g, ''))}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      {unit && <i>{unit}</i>}
    </div>
  )
}

function LegacyBanner({ uid, data, onImported }: { uid: string; data: AppData; onImported: () => Promise<void> }) {
  const [legacy, setLegacy] = useState(() => readDeviceLegacy(uid))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  if (!legacy && !msg) return null
  if (!legacy) return <div className="banner"><span>{msg}</span></div>

  const run = async () => {
    setBusy(true)
    try {
      const { imported, skipped } = await importLegacy(legacy, data.program)
      dismissDeviceLegacy(uid)
      setLegacy(null)
      setMsg(`Imported ${imported} workout${imported === 1 ? '' : 's'}${skipped ? ` (${skipped} already imported)` : ''}.`)
      await onImported()
    } catch (e) {
      setMsg(`Import stopped: ${e instanceof Error ? e.message : e}. Try again from Account.`)
      setLegacy(null)
    } finally {
      setBusy(false)
    }
  }

  const n = legacy.history.length
  return (
    <div className="banner">
      <span>This device has {n} workout{n === 1 ? '' : 's'} from the old version of Split. Add them to your account?</span>
      <div className="banner-actions">
        <button type="button" className="linkbtn" onClick={run} disabled={busy}>{busy ? 'Importing…' : 'Import'}</button>
        <button type="button" className="linkbtn muted" onClick={() => { dismissDeviceLegacy(uid); setLegacy(null) }} disabled={busy}>Not now</button>
      </div>
    </div>
  )
}
