import { useState } from 'react'
import { createCustomExercise, updateCustomExercise } from '../lib/api'
import { EQUIPMENT, MUSCLES, MUSCLE_LABEL } from '../lib/library'
import type { Exercise, Muscle } from '../lib/types'

type Props = { uid: string; initial?: Exercise; onSaved: (x: Exercise) => void; onCancel: () => void }

export default function CustomExerciseForm({ uid, initial, onSaved, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [equipment, setEquipment] = useState(initial?.equipment || 'Machine')
  const [primary, setPrimary] = useState<Muscle[]>(initial?.primary_muscles ?? [])
  const [secondary, setSecondary] = useState<Muscle[]>(initial?.secondary_muscles ?? [])
  const [steps, setSteps] = useState((initial?.steps ?? []).join('\n'))
  const [tip, setTip] = useState(initial?.tip ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const toggle = (list: Muscle[], set: (m: Muscle[]) => void, m: Muscle) =>
    set(list.includes(m) ? list.filter(x => x !== m) : [...list, m])

  const save = async () => {
    if (!name.trim()) { setError('Give the exercise a name'); return }
    if (!primary.length) { setError('Pick at least one main muscle, so filters and stats can find it'); return }
    setBusy(true); setError('')
    const input = {
      name: name.trim().slice(0, 80), equipment, primary_muscles: primary,
      secondary_muscles: secondary.filter(m => !primary.includes(m)),
      steps: steps.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 30), tip: tip.trim().slice(0, 500),
    }
    try { onSaved(initial ? await updateCustomExercise(initial.id, input) : await createCustomExercise(uid, input)) }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }

  return (
    <div className="form">
      <label className="flabel" htmlFor="cx-name">Name</label>
      <input id="cx-name" className="text" value={name} maxLength={80} placeholder="e.g. Landmine press" onChange={e => setName(e.target.value)} />

      <label className="flabel" htmlFor="cx-equipment">Equipment</label>
      <select id="cx-equipment" className="text" value={equipment} onChange={e => setEquipment(e.target.value)}>
        {EQUIPMENT.map(x => <option key={x}>{x}</option>)}
      </select>

      <div className="flabel">Main muscles</div>
      <div className="chips wrapped" role="group" aria-label="Main muscles">
        {MUSCLES.map(m => (
          <button key={m} type="button" className="chip" aria-pressed={primary.includes(m)} onClick={() => toggle(primary, setPrimary, m)}>{MUSCLE_LABEL[m]}</button>
        ))}
      </div>

      <div className="flabel">Also works <span className="muted">(optional)</span></div>
      <div className="chips wrapped" role="group" aria-label="Secondary muscles">
        {MUSCLES.filter(m => !primary.includes(m)).map(m => (
          <button key={m} type="button" className="chip small" aria-pressed={secondary.includes(m)} onClick={() => toggle(secondary, setSecondary, m)}>{MUSCLE_LABEL[m]}</button>
        ))}
      </div>

      <label className="flabel" htmlFor="cx-steps">How to do it <span className="muted">(optional, one step per line)</span></label>
      <textarea id="cx-steps" className="text" rows={4} value={steps} onChange={e => setSteps(e.target.value)} />

      <label className="flabel" htmlFor="cx-tip">Tip <span className="muted">(optional)</span></label>
      <input id="cx-tip" className="text" value={tip} maxLength={500} onChange={e => setTip(e.target.value)} />

      {error && <p className="error" role="alert">{error}</p>}
      <div className="row-actions">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Create exercise'}</button>
      </div>
    </div>
  )
}
