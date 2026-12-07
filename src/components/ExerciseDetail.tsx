import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { IC } from '../lib/icons'
import { getExercise } from '../lib/api'
import { muscleList } from '../lib/library'
import type { Exercise, ExerciseSummary } from '../lib/types'
import ExImage from './ExImage'

/** How-to for one exercise: photos, muscles, steps, tip. Loads the long text on demand. */
export default function ExerciseDetail({ summary, full }: { summary: ExerciseSummary; full?: Exercise }) {
  const [ex, setEx] = useState<Exercise | null>(full ?? null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (full) { setEx(full); return }
    let live = true
    setEx(null)
    getExercise(summary.id).then(x => live && setEx(x)).catch(e => live && setError(e instanceof Error ? e.message : String(e)))
    return () => { live = false }
  }, [summary.id, full])

  const s = ex ?? summary
  return (
    <div className="detail">
      {s.images.length > 0 && (
        <div className="photos">
          {s.images.slice(0, 2).map((p, i) => <ExImage key={p} path={p} alt={`${s.name}, ${i === 0 ? 'start' : 'end'} position`} />)}
        </div>
      )}
      <dl className="facts">
        <div><dt>Works</dt><dd>{muscleList(s.primary_muscles) || '—'}</dd></div>
        {s.secondary_muscles.length > 0 && <div><dt>Also</dt><dd>{muscleList(s.secondary_muscles)}</dd></div>}
        <div><dt>Equipment</dt><dd>{s.equipment || '—'}</dd></div>
        {s.level && <div><dt>Level</dt><dd className="cap">{s.level}</dd></div>}
      </dl>
      {error && <p className="error">{error}</p>}
      {!ex && !error && <p className="note">Loading how-to…</p>}
      {ex && ex.steps.length > 0 && <ol className="steps">{ex.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>}
      {ex?.tip && <p className="tip">Tip: {ex.tip}</p>}
      {ex && ex.steps.length === 0 && !ex.tip && <p className="note">No instructions for this one yet</p>}
      <a className="demo" href={'https://www.youtube.com/results?search_query=' + encodeURIComponent(s.name + ' exercise form')} target="_blank" rel="noopener">Watch a demo <ArrowUpRight {...IC} size={16} /></a>
      {s.source === 'free-exercise-db' && <p className="credit">Photos and steps: free-exercise-db (public domain)</p>}
    </div>
  )
}
