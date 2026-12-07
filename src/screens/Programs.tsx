import { useState } from 'react'
import { deleteProgram, duplicateProgram, getProgram, setActiveProgram } from '../lib/api'
import type { ProgramSummary } from '../lib/types'

type Props = {
  programs: ProgramSummary[]
  onEdit: (id: string) => void
  onNew: () => void
  onLibrary: () => void
  onChanged: () => Promise<void>
}

export default function ProgramsScreen({ programs, onEdit, onNew, onLibrary, onChanged }: Props) {
  const [busy, setBusy] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [msg, setMsg] = useState('')

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id); setMsg('')
    try { await fn(); await onChanged(); setMsg(done) }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(null) }
  }

  const remove = (p: ProgramSummary) => {
    if (armed !== p.id) { setArmed(p.id); return }
    setArmed(null)
    run(p.id, async () => {
      await deleteProgram(p.id)
      // Keep one program active
      const next = programs.find(x => x.id !== p.id)
      if (p.is_active && next) await setActiveProgram(next.id)
    }, `Deleted ${p.name}. Its workouts stay in your history.`)
  }

  const sorted = [...programs].sort((a, b) => Number(b.is_active) - Number(a.is_active))

  return (
    <>
      <header>
        <h1>Programs</h1>
        <p className="sub">Your active program is the one the Workout tab follows</p>
      </header>
      {msg && <p className="banner" role="status">{msg}</p>}
      <div className="list" style={{ marginTop: 12 }}>
        {sorted.map(p => (
          <section key={p.id} className={'ex prog' + (p.is_active ? ' active' : '')}>
            <div className="hhead">
              <div style={{ minWidth: 0 }}>
                <div className="hdate">{p.name}</div>
                <div className="hday">{p.day_count} day{p.day_count === 1 ? '' : 's'}</div>
              </div>
              {p.is_active
                ? <span className="pill">Active</span>
                : <button type="button" className="btn" disabled={busy !== null} onClick={() => run(p.id, () => setActiveProgram(p.id), `Now training with ${p.name}.`)}>Use</button>}
            </div>
            <div className="prog-actions">
              <button type="button" className="linkbtn small" onClick={() => onEdit(p.id)}>Edit</button>
              <button type="button" className="linkbtn small" disabled={busy !== null}
                onClick={() => run(p.id, async () => duplicateProgram(await getProgram(p.id)), `Made a copy of ${p.name}.`)}>Duplicate</button>
              {programs.length > 1 && (
                <button type="button" className={'linkbtn small' + (armed === p.id ? ' danger' : ' muted')} disabled={busy !== null} onClick={() => remove(p)}>
                  {armed === p.id ? 'Tap to delete' : 'Delete'}
                </button>
              )}
            </div>
          </section>
        ))}
      </div>
      <button type="button" className="finish" onClick={onNew}>New program</button>
      <button type="button" className="finish confirm" style={{ marginTop: 10 }} onClick={onLibrary}>Exercise library</button>
    </>
  )
}
