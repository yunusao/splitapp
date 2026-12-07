import { useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { AppData } from '../App'
import { deleteAccount, updateUnit } from '../lib/api'
import { clearDraft } from '../lib/draft'
import { importLegacy, parseLegacy } from '../lib/legacy'
import { supabase } from '../lib/supabase'
import type { Profile, Unit } from '../lib/types'
import Segmented from '../components/Segmented'

type Props = { session: Session; data: AppData; onProfile: (p: Profile) => void; onImported: () => Promise<void> }

const PROVIDER_NAMES: Record<string, string> = { google: 'Google', azure: 'Microsoft' }


export default function AccountScreen({ session, data, onProfile, onImported }: Props) {
  const { profile, workouts, program } = data
  const user = session.user
  const provider = PROVIDER_NAMES[String(user.app_metadata.provider)] ?? String(user.app_metadata.provider ?? '')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const setUnit = async (unit: Unit) => {
    if (unit === profile.unit) return
    try { await updateUnit(profile.id, unit); onProfile({ ...profile, unit }); setMsg(`New sets will be logged in ${unit}.`) }
    catch (e) { setMsg(`Couldn't change units: ${e instanceof Error ? e.message : e}`) }
  }

  const importFile = async (f: File) => {
    setBusy(true); setMsg('')
    try {
      const legacy = parseLegacy(JSON.parse(await f.text()))
      if (!legacy) throw new Error("That file isn't a Split backup. Pick the .json file the old app exported.")
      const { imported, skipped } = await importLegacy(legacy, program)
      await onImported()
      setMsg(`Imported ${imported} workout${imported === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} already in your account` : ''}.`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), profile, program, workouts }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `split-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setMsg('Export downloaded')
  }

  const signOut = async () => { await supabase.auth.signOut() }

  const remove = async () => {
    setBusy(true)
    try { clearDraft(profile.id); await deleteAccount() }
    catch (e) { setMsg(`Couldn't delete your account: ${e instanceof Error ? e.message : e}`); setBusy(false) }
  }

  return (
    <>
      <header><h1>Account</h1></header>
      {msg && <p className="banner" role="status">{msg}</p>}
      <div className="list" style={{ marginTop: 12 }}>
        <section className="ex">
          <div className="acct">
            <div className="acct-name">{profile.display_name || user.email}</div>
            <div className="hday">{user.email}{provider && ` · signed in with ${provider}`}</div>
          </div>
          <button type="button" className="finish confirm" style={{ marginTop: 0 }} onClick={signOut}>Sign out</button>
        </section>

        <section className="ex">
          <div className="hday">Units</div>
          <Segmented label="Weight units" value={profile.unit} onChange={(u: Unit) => setUnit(u)}
            options={[{ value: 'lb', label: 'Pounds (lb)' }, { value: 'kg', label: 'Kilograms (kg)' }]} />
          <p className="note" style={{ margin: 0 }}>Past workouts keep the unit they were logged in</p>
        </section>

        <section className="ex">
          <div className="hday">Your data</div>
          <p className="note" style={{ margin: 0 }}>{workouts.length} workouts saved to your account.</p>
          <button type="button" className="finish confirm" style={{ marginTop: 0 }} onClick={exportData}>Export my data</button>
          <button type="button" className="finish confirm" style={{ marginTop: 0 }} disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? 'Importing…' : 'Import old Split backup'}
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} />
        </section>

        <section className="ex">
          <div className="hday">Delete account</div>
          <p className="note" style={{ margin: 0 }}>Permanently deletes your account, program and every workout. This can't be undone.</p>
          <label className="note" htmlFor="confirm-delete" style={{ margin: 0 }}>Type DELETE to confirm</label>
          <div className="field">
            <input id="confirm-delete" value={confirmText} onChange={e => setConfirmText(e.target.value)} autoComplete="off" style={{ textAlign: 'left', paddingRight: 8 }} />
          </div>
          <button type="button" className="finish confirm danger" style={{ marginTop: 0 }} disabled={confirmText !== 'DELETE' || busy} onClick={remove}>
            Delete my account
          </button>
        </section>
      </div>
    </>
  )
}
