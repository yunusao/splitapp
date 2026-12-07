import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from './lib/supabase'
import { getActiveProgram, getProfile, listPrograms, listWorkouts, setActiveProgram } from './lib/api'
import type { Profile, Program, ProgramSummary, Workout } from './lib/types'
import SignIn from './screens/SignIn'
import WorkoutScreen from './screens/Workout'
import HistoryScreen from './screens/History'
import AccountScreen from './screens/Account'
import ProgressSheet from './screens/ProgressSheet'
import ProgramsScreen from './screens/Programs'
import ProgramEditor from './screens/ProgramEditor'
import NewProgram from './screens/NewProgram'
import ExercisePicker from './screens/ExercisePicker'
import { CalendarDays, CircleUser, Dumbbell, LayoutGrid, type LucideIcon } from 'lucide-react'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!isConfigured) return <NotConfigured />
  if (session === undefined) return <Splash text="Loading…" />
  if (!session) return <SignIn />
  return <SignedIn key={session.user.id} session={session} />
}

export type AppData = { profile: Profile; program: Program; programs: ProgramSummary[]; workouts: Workout[] }
type View = 'workout' | 'history' | 'programs' | 'account'
type ProgramsView = { kind: 'list' } | { kind: 'new' } | { kind: 'edit'; id: string } | { kind: 'library' }

const NAV: { view: View; label: string; Icon: LucideIcon }[] = [
  { view: 'workout', label: 'Workout', Icon: Dumbbell }, { view: 'history', label: 'History', Icon: CalendarDays },
  { view: 'programs', label: 'Programs', Icon: LayoutGrid }, { view: 'account', label: 'Account', Icon: CircleUser },
]

function SignedIn({ session }: { session: Session }) {
  const uid = session.user.id
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('workout')
  const [progressId, setProgressId] = useState<string | null>(null)

  const [needsProgram, setNeedsProgram] = useState(false)
  const [pview, setPview] = useState<ProgramsView>({ kind: 'list' })

  const inflight = useRef<Promise<void> | null>(null)
  const load = useCallback(() => {
    inflight.current ??= (async () => {
      setError('')
      try {
        const [profile, programs, workouts] = await Promise.all([getProfile(uid), listPrograms(), listWorkouts()])
        if (!programs.length) { setNeedsProgram(true); setData(null); return }
        let program = await getActiveProgram()
        if (!program) {
          // Programs exist but none is active (e.g. the active one was deleted elsewhere): use the newest.
          await setActiveProgram(programs[0].id)
          program = await getActiveProgram()
        }
        if (!program) throw new Error('Could not load your program')
        setNeedsProgram(false)
        setData({ profile, program, programs: await listPrograms(), workouts })
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        inflight.current = null
      }
    })()
    return inflight.current
  }, [uid])

  const refreshWorkouts = useCallback(async () => {
    const workouts = await listWorkouts()
    setData(d => (d ? { ...d, workouts } : d))
  }, [])

  const go = (v: View) => { setView(v); if (v === 'programs') setPview({ kind: 'list' }); window.scrollTo({ top: 0 }) }

  useEffect(() => { load() }, [load])

  if (error) {
    return (
      <Splash text="Couldn't load your data. Check your connection and try again." detail={error}>
        <button type="button" className="finish" onClick={load}>Try again</button>
      </Splash>
    )
  }
  if (needsProgram) {
    return (
      <main className="wrap firstrun">
        <NewProgram uid={uid} unit="lb" firstRun onCreated={() => load()} />
      </main>
    )
  }
  if (!data) return <Splash text="Loading your program…" />

  return (
    <>
      <main className="wrap">
        {view === 'workout' && (
          <WorkoutScreen uid={uid} data={data} onSaved={refreshWorkouts} onProgress={setProgressId} onImported={refreshWorkouts}
            onEditProgram={() => { setView('programs'); setPview({ kind: 'edit', id: data.program.id }); window.scrollTo({ top: 0 }) }} />
        )}
        {view === 'history' && <HistoryScreen data={data} onChanged={refreshWorkouts} />}
        {view === 'programs' && pview.kind === 'list' && (
          <ProgramsScreen programs={data.programs} onChanged={load}
            onEdit={id => { setPview({ kind: 'edit', id }); window.scrollTo({ top: 0 }) }}
            onNew={() => { setPview({ kind: 'new' }); window.scrollTo({ top: 0 }) }}
            onLibrary={() => setPview({ kind: 'library' })} />
        )}
        {view === 'programs' && pview.kind === 'new' && (
          <NewProgram uid={uid} unit={data.profile.unit} firstRun={false} onCancel={() => setPview({ kind: 'list' })}
            onCreated={async () => { await load(); setPview({ kind: 'list' }); window.scrollTo({ top: 0 }) }} />
        )}
        {view === 'programs' && pview.kind === 'edit' && (
          <ProgramEditor key={pview.id} uid={uid} programId={pview.id} unit={data.profile.unit}
            onDone={async saved => { if (saved) await load(); setPview({ kind: 'list' }); window.scrollTo({ top: 0 }) }} />
        )}
        {view === 'programs' && pview.kind === 'library' && (
          <>
            <ProgramsScreen programs={data.programs} onChanged={load} onEdit={id => setPview({ kind: 'edit', id })} onNew={() => setPview({ kind: 'new' })} onLibrary={() => setPview({ kind: 'library' })} />
            <ExercisePicker uid={uid} mode="browse" title="Exercise library" onClose={() => setPview({ kind: 'list' })} />
          </>
        )}
        {view === 'account' && (
          <AccountScreen session={session} data={data} onProfile={p => setData(d => (d ? { ...d, profile: p } : d))} onImported={refreshWorkouts} />
        )}
      </main>
      <nav className="nav" aria-label="Sections">
        {NAV.map(({ view: v, label, Icon }) => (
          <button key={v} type="button" aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
            <Icon size={22} strokeWidth={view === v ? 2 : 1.5} aria-hidden /><span>{label}</span>
          </button>
        ))}
      </nav>
      {progressId && <ProgressSheet data={data} exerciseId={progressId} onClose={() => setProgressId(null)} />}
    </>
  )
}

function Splash({ text, detail, children }: { text: string; detail?: string; children?: React.ReactNode }) {
  return (
    <main className="wrap splash">
      <div className="brand">Split</div>
      <p className="sub">{text}</p>
      {detail && <p className="note">{detail}</p>}
      {children}
    </main>
  )
}

function NotConfigured() {
  return (
    <Splash text="Supabase isn't connected yet.">
      <p className="note">
        Copy <code>.env.example</code> to <code>.env.local</code>, add your project URL and publishable key, then restart
        <code> npm run dev</code>. SETUP.md has the full steps.
      </p>
    </Splash>
  )
}
