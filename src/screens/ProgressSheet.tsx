import type { AppData } from '../App'
import Sets from '../components/Sets'
import Sheet from '../components/Sheet'
import { fmtDate, fmtShortDate, progressFor } from '../lib/logic'

export default function ProgressSheet({ data, exerciseId, onClose }: { data: AppData; exerciseId: string; onClose: () => void }) {
  const name = data.program.program_days.flatMap(d => d.program_exercises).find(pe => pe.exercise.id === exerciseId)?.exercise.name
    ?? data.workouts.flatMap(w => w.workout_sets).find(s => s.exercise_id === exerciseId)?.exercise_name ?? 'Exercise'
  const pts = progressFor(data.workouts, exerciseId)
  const unit = pts[pts.length - 1]?.unit ?? data.profile.unit
  return (
    <Sheet label={`${name} progress`} onClose={onClose}>{close => (<>
        <div className="sheet-head" data-grab>
          <h2>{name}</h2>
          <button type="button" className="linkbtn" onClick={close}>Done</button>
        </div>
        <div className="sheet-body">
        {pts.length === 0 ? (
          <p className="empty">No finished sessions for this exercise yet</p>
        ) : (
          <>
            <p className="sub">Heaviest set per session ({unit})</p>
            <Chart values={pts.map(p => p.top)} labels={pts.map(p => fmtShortDate(p.date))} unit={unit} />
            <ul className="hlist">
              {[...pts].reverse().map((p, i) => (
                <li key={i}><span>{fmtDate(p.date)}</span><span className="hsets"><Sets sets={p.sets} unit={p.unit} /></span></li>
              ))}
            </ul>
          </>
        )}
        </div>
      </>)}
    </Sheet>
  )
}

/** Rounded axis ticks: 3 lines on a 5/10/25/50 step so labels read like plate math, not 9 / 80 / 152. */
function ticks(lo: number, hi: number) {
  const span = Math.max(hi - lo, 5)
  const step = [5, 10, 25, 50, 100, 250].find(s => span / s <= 3) ?? 500
  const min = Math.max(0, Math.floor(lo / step) * step)
  const max = Math.max(min + step, Math.ceil(hi / step) * step)
  const out: number[] = []
  for (let t = min; t <= max + 1e-9; t += step) out.push(t)
  return { min, max, out }
}

/** Monotone cubic path through the points, so the line never overshoots a real value. */
function smooth(p: [number, number][]) {
  if (p.length < 3) return p.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ')
  const n = p.length, d: number[] = [], m: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]))
  m.push(d[0])
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2)
  m.push(d[n - 2])
  let path = `M${p[0][0]},${p[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3
    path += ` C${p[i][0] + h},${p[i][1] + m[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - m[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`
  }
  return path
}

function Chart({ values, labels, unit }: { values: number[]; labels: string[]; unit: string }) {
  const W = 340, H = 180, pl = 36, pr = 40, pt = 16, pb = 24
  const { min, max, out } = ticks(Math.min(...values), Math.max(...values))
  const x = (i: number) => (values.length === 1 ? (pl + W - pr) / 2 : pl + (i * (W - pl - pr)) / (values.length - 1))
  const y = (v: number) => pt + (1 - (v - min) / (max - min)) * (H - pt - pb)
  const pts = values.map((v, i) => [x(i), y(v)] as [number, number])
  const line = smooth(pts)
  const last = values.length - 1
  const area = `${line} L${x(last)},${H - pb} L${x(0)},${H - pb} Z`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`Heaviest set went from ${values[0]} to ${values[last]} ${unit}`}>
      <defs>
        <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" className="chart-stop-a" /><stop offset="1" className="chart-stop-b" />
        </linearGradient>
      </defs>
      {out.map(t => (
        <g key={t}>
          <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} className="grid-line" />
          <text x={pl - 8} y={y(t) + 3.5} textAnchor="end" className="axis">{t}</text>
        </g>
      ))}
      <path d={area} className="area" />
      <path d={line} className="line" />
      {values.map((v, i) => i !== last && <circle key={i} cx={x(i)} cy={y(v)} r={2.5} className="dot" />)}
      <circle cx={x(last)} cy={y(values[last])} r={5} className="dot last" />
      <text x={x(last) + 9} y={y(values[last]) + 4} className="lastlabel">{values[last]}</text>
      <text x={x(0)} y={H - 6} textAnchor={values.length === 1 ? 'middle' : 'start'} className="axis">{labels[0]}</text>
      {values.length > 1 && <text x={x(last)} y={H - 6} textAnchor="end" className="axis">{labels[last]}</text>}
    </svg>
  )
}
