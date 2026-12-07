import { useState } from 'react'
import { signIn, type Provider } from '../lib/supabase'
import Sets from '../components/Sets'

// Which sign-in buttons to show, e.g. VITE_AUTH_PROVIDERS=google,azure. Google only until Microsoft is set up.
const PROVIDERS = ((import.meta.env.VITE_AUTH_PROVIDERS as string | undefined) ?? 'google').split(',').map(s => s.trim())

export default function SignIn() {
  const [busy, setBusy] = useState<Provider | null>(null)
  const [error, setError] = useState('')

  const go = async (p: Provider) => {
    setBusy(p); setError('')
    const { error } = await signIn(p)
    if (error) { setError(error.message); setBusy(null) }
  }

  return (
    <main className="wrap signin">
      <div className="brand">Split</div>
      <h1>Log every set and know when to go heavier</h1>
      <Preview />
      <ul className="pitch">
        <li>Your training split, day by day</li>
        <li>Weight and reps for every set, with last session beside it</li>
        <li>A nudge to add weight when you hit your target reps</li>
        <li>History and progress charts for every exercise</li>
      </ul>
      <div className="providers">
        {PROVIDERS.includes('google') && <button type="button" className="provider" disabled={busy !== null} onClick={() => go('google')}>
          <GoogleMark /> {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}
        </button>}
        {PROVIDERS.includes('azure') && <button type="button" className="provider" disabled={busy !== null} onClick={() => go('azure')}>
          <MicrosoftMark /> {busy === 'azure' ? 'Opening Microsoft…' : 'Continue with Microsoft'}
        </button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="note">Free to use. Your workouts are private to your account.</p>
    </main>
  )
}

/** What the app does, shown rather than described: last session, the nudge, today's sets. */
function Preview() {
  const last = [{ weight: 185, reps: 10 }, { weight: 185, reps: 10 }, { weight: 185, reps: 10 }]
  return (
    <figure className="preview" aria-label="Example: bench press, 185 for 10 on every set last time, so the app suggests 190 today">
      <div className="preview-card" aria-hidden="true">
        <div className="preview-head">
          <span className="preview-name">Barbell bench press</span>
          <span className="target">3 × 6–10</span>
        </div>
        <div className="preview-last"><span className="lbl">Last</span><Sets sets={last} unit="lb" /></div>
        <div className="up">You hit 3 × 6–10 last time. Try 190 lb today</div>
        <div className="preview-sets">
          {[10, 9, null].map((r, i) => (
            <div key={i} className="preview-set">
              <span className="lbl">Set {i + 1}</span>
              <span className={'preview-cell' + (r ? ' filled' : '')}>190 <i>lb</i></span>
              <span className={'preview-cell' + (r ? ' filled' : '')}>{r ?? '–'}</span>
            </div>
          ))}
        </div>
      </div>
    </figure>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.5 5.8c4.4-4 6.8-10 6.8-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 21 21" width="18" height="18" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  )
}
