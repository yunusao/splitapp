import { fmtNum } from '../lib/logic'

/** Split's signature: sets written the way lifters write them on a whiteboard, 135×8 · 135×8, in mono figures. */
export default function Sets({ sets, unit }: { sets: { weight: number | null; reps: number | null }[]; unit?: string }) {
  return (
    <span className="sets">
      {sets.map((s, i) => (
        <span key={i} className="set">
          {i > 0 && <span className="sep"> · </span>}
          {s.weight === null ? '–' : fmtNum(s.weight)}<span className="x">×</span>{s.reps ?? '–'}
          {unit && i === sets.length - 1 && <span className="unit"> {unit}</span>}
        </span>
      ))}
    </span>
  )
}
