import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import Sets from '../components/Sets'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IC } from '../lib/icons'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import Segmented from '../components/Segmented'
import { DRAG_SLOP, SPRING, SPRING_THROWN, VelocityTracker, prefersReducedMotion, project, rubberband, tick } from '../lib/physics'
import type { AppData } from '../App'
import { deleteWorkout } from '../lib/api'
import { addMonths, dateKey, groupByDay, monthGrid, monthStart, sameMonth, weekStart, weekStreak, workoutTag } from '../lib/calendar'
import { fmtDate, groupSets } from '../lib/logic'
import type { Workout } from '../lib/types'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export default function HistoryScreen({ data, onChanged }: { data: AppData; onChanged: () => Promise<void> }) {
  const { workouts, program } = data
  const today = useMemo(() => new Date(), [])
  const latest = workouts[0] ? new Date(workouts[0].performed_at) : null
  const [month, setMonth] = useState(() => monthStart(latest ?? today))
  const [selected, setSelected] = useState<string | null>(() => (latest ? dateKey(latest) : null))
  const [view, setView] = useState<'calendar' | 'list'>('calendar')
  const [armed, setArmed] = useState<string | null>(null)
  const [msg, setMsg] = useState('')

  const byDay = useMemo(() => groupByDay(workouts), [workouts])
  const inMonth = useMemo(() => workouts.filter(w => sameMonth(new Date(w.performed_at), month)), [workouts, month])
  const thisWeek = useMemo(() => workouts.filter(w => new Date(w.performed_at) >= weekStart(today)).length, [workouts, today])
  const streak = useMemo(() => weekStreak(workouts, today), [workouts, today])
  const atCurrentMonth = sameMonth(month, today)
  const todayKey = dateKey(today)

  const canGo = (n: number) => addMonths(month, n) <= monthStart(today)
  const changeMonth = (n: number) => {
    const next = addMonths(month, n)
    if (next > monthStart(today)) return
    setMonth(next)
    // Select the latest workout day in that month, if any
    const first = workouts.find(w => sameMonth(new Date(w.performed_at), next))
    setSelected(first ? dateKey(first.performed_at) : null)
    setArmed(null)
  }

  const remove = async (id: string) => {
    if (armed !== id) { setArmed(id); return }
    setArmed(null)
    try { await deleteWorkout(id); await onChanged(); setMsg('Workout deleted') }
    catch (e) { setMsg(`Couldn't delete: ${e instanceof Error ? e.message : e}`) }
  }

  const card = (w: Workout) => {
    const tag = workoutTag(w, program)
    return (
      <section key={w.id} className="ex">
        <div className="hhead">
          <div>
            <div className="hdate">{fmtDate(w.performed_at)}</div>
            <div className="hday"><span className={`tag c${tag.color}`}>{tag.label}</span> {w.day_title}</div>
          </div>
          <button type="button" className={'linkbtn small' + (armed === w.id ? ' danger' : '')} onClick={() => remove(w.id)}>
            {armed === w.id ? 'Tap to delete' : 'Delete'}
          </button>
        </div>
        <ul className="hlist">
          {groupSets(w.workout_sets).map((g, i) => (
            <li key={i}><span>{g.name}</span><span className="hsets"><Sets sets={g.sets} unit={g.sets[0].unit} /></span></li>
          ))}
        </ul>
      </section>
    )
  }

  // ---- Month paging: the grid tracks the finger 1:1, resists where there's no next month,
  // and a flick is projected forward to decide whether to turn the page.
  const cal = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const travel = useTransform(x, v => 1 - Math.min(0.6, Math.abs(v) / ((cal.current?.offsetWidth ?? 360) * 1.4)))
  const pan = useRef<{ id: number; x0: number; y0: number; from: number; active: boolean } | null>(null)
  const paging = useRef(0)
  const tracker = useRef(new VelocityTracker())

  const page = async (n: number, velocity = 0) => {
    if (!canGo(n)) return
    const w = cal.current?.offsetWidth ?? 360
    const token = ++paging.current
    if (prefersReducedMotion()) { changeMonth(n); return }
    // Out along the direction of travel, keeping the finger's speed…
    await animate(x, -n * w, { ...SPRING, duration: 0.3, velocity })
    if (paging.current !== token) return
    changeMonth(n)
    tick()
    // …and the new month comes in from the opposite edge
    x.set(n * w * 0.6)
    animate(x, 0, SPRING)
  }

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    paging.current++ // grabbing mid-flight stops the page turn where it is
    x.stop()
    pan.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: x.get(), active: false }
    tracker.current.reset()
    tracker.current.add(e.timeStamp, e.clientX)
  }
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const p = pan.current
    if (!p || p.id !== e.pointerId) return
    tracker.current.add(e.timeStamp, e.clientX)
    const dx = e.clientX - p.x0, dy = e.clientY - p.y0
    if (!p.active) {
      if (Math.abs(dy) > DRAG_SLOP && Math.abs(dy) > Math.abs(dx)) { pan.current = null; return } // a scroll, not a swipe
      if (Math.abs(dx) < DRAG_SLOP) return
      p.active = true
      p.x0 = e.clientX
      if (e.type === 'pointermove') cal.current?.setPointerCapture(e.pointerId)
      return
    }
    const w = cal.current?.offsetWidth ?? 360
    const raw = p.from + (e.clientX - p.x0)
    // Dragging left asks for the next month; past the current month there isn't one
    x.set(raw < 0 && !canGo(1) ? rubberband(raw, w) : raw > 0 && !canGo(-1) ? rubberband(raw, w) : raw)
  }
  const onUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerup') onMove(e) // the release point counts too
    const p = pan.current
    pan.current = null
    if (!p || p.id !== e.pointerId || !p.active) {
      if (x.get() !== 0 && !p?.active) animate(x, 0, SPRING)
      return
    }
    const w = cal.current?.offsetWidth ?? 360
    const v = tracker.current.velocity()
    const rest = x.get() + project(v, 0.99)
    const n = rest < -w * 0.35 ? 1 : rest > w * 0.35 ? -1 : 0
    if (n && canGo(n)) page(n, v)
    else animate(x, 0, { ...(Math.abs(v) > 300 ? SPRING_THROWN : SPRING), velocity: v })
  }

  const selectedWorkouts = selected ? byDay.get(selected) ?? [] : []
  const monthLabel = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <>
      <header className="hist-head">
        <h1>History</h1>
        <Segmented small label="History view" value={view} onChange={setView}
          options={[{ value: 'calendar', label: 'Calendar' }, { value: 'list', label: 'List' }]} />
      </header>

      <div className="stats" aria-label="Summary">
        <div><b>{inMonth.length}</b><span>this month</span></div>
        <div><b>{thisWeek}</b><span>this week</span></div>
        <div><b>{streak}</b><span>week streak</span></div>
      </div>

      <div className="month-nav">
        <button type="button" className="iconbtn" aria-label="Previous month" onClick={() => (view === 'calendar' ? page(-1) : changeMonth(-1))}><ChevronLeft {...IC} /></button>
        <h2 aria-live="polite">{monthLabel}</h2>
        <button type="button" className="iconbtn" aria-label="Next month" disabled={atCurrentMonth} onClick={() => (view === 'calendar' ? page(1) : changeMonth(1))}><ChevronRight {...IC} /></button>
      </div>

      {msg && <p className="status" role="status">{msg}</p>}

      {view === 'calendar' && (
        <>
          <div className="cal" ref={cal} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <motion.div className="cal-page" role="grid" aria-label={monthLabel} style={{ x, opacity: travel }}>
            <div className="cal-row head" role="row">{WEEKDAYS.map((d, i) => <div key={i} role="columnheader">{d}</div>)}</div>
            {monthGrid(month).map((week, wi) => (
              <div className="cal-row" role="row" key={wi}>
                {week.map((d, di) => {
                  if (!d) return <div key={di} className="cal-cell empty" role="gridcell" />
                  const k = dateKey(d)
                  const ws = byDay.get(k) ?? []
                  const future = k > todayKey
                  const tags = ws.map(w => workoutTag(w, program))
                  return (
                    <button key={di} type="button" role="gridcell"
                      className={'cal-cell' + (k === todayKey ? ' today' : '') + (k === selected ? ' sel' : '') + (future ? ' future' : '') + (ws.length ? ' has' : '')}
                      aria-selected={k === selected} disabled={future}
                      aria-label={d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + (ws.length ? `, ${tags.map(t => t.label).join(', ')}` : ', no workout')}
                      onClick={() => { setSelected(k); setArmed(null) }}>
                      <span className="cal-num">{d.getDate()}</span>
                      {tags.slice(0, 1).map((t, i) => <span key={i} className={`tag c${t.color}`}>{t.label}</span>)}
                      {tags.length > 1 && <span className="cal-more">+{tags.length - 1}</span>}
                    </button>
                  )
                })}
              </div>
            ))}
          </motion.div>
          </div>

          <div className="day-detail">
            {workouts.length === 0 ? (
              <div className="empty">No workouts yet. Log your sets and tap <b>Finish workout</b>, and each session shows up on this calendar.</div>
            ) : !selected ? (
              <p className="note">{inMonth.length ? 'Tap a day to see the workout' : 'No workouts this month'}</p>
            ) : selectedWorkouts.length === 0 ? (
              <p className="note">{new Date(selected + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}: rest day.</p>
            ) : (
              <div className="list">{selectedWorkouts.map(card)}</div>
            )}
          </div>
        </>
      )}

      {view === 'list' && (
        inMonth.length === 0
          ? <p className="note">No workouts in {monthLabel}.</p>
          : <div className="list">{inMonth.map(card)}</div>
      )}
    </>
  )
}
