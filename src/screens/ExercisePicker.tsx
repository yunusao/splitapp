import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, Plus } from 'lucide-react'
import { IC } from '../lib/icons'
import ExerciseDetail from '../components/ExerciseDetail'
import { deleteCustomExercise, getExercise } from '../lib/api'
import { EQUIPMENT, MUSCLE_GROUPS, filterLibrary, muscleList, useLibrary, type LibraryFilter } from '../lib/library'
import type { Exercise, ExerciseSummary } from '../lib/types'
import CustomExerciseForm from './CustomExerciseForm'
import Sheet from '../components/Sheet'
import { motion } from 'motion/react'

type Props = {
  uid: string
  title: string
  /** 'pick' adds exercises to a program day; 'browse' is the library on its own. */
  mode: 'pick' | 'browse'
  onPick?: (x: ExerciseSummary) => void
  onClose: () => void
  /** Start filtered to one muscle group (a MUSCLE_GROUPS label). */
  initialGroup?: string | null
  /** Exercises already chosen, shown with a check mark. */
  selectedIds?: string[]
}

type View = { kind: 'list' } | { kind: 'detail'; x: ExerciseSummary } | { kind: 'create' } | { kind: 'edit'; x: Exercise }

const PAGE = 60

export default function ExercisePicker({ uid, title, mode, onPick, onClose, initialGroup = null, selectedIds = [] }: Props) {
  const { items, error, refresh } = useLibrary()
  const [filter, setFilter] = useState<LibraryFilter>({ query: '', group: initialGroup, equipment: null, mineOnly: false })
  const [shown, setShown] = useState(PAGE)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [added, setAdded] = useState<string[]>(selectedIds)
  const [msg, setMsg] = useState('')
  const [armed, setArmed] = useState(false)

  // Pushing to a detail starts at the top; coming back restores your place in the list
  const body = useRef<HTMLDivElement>(null)
  const listScroll = useRef(0)
  const onList = view.kind === 'list'
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    el.scrollTop = onList ? listScroll.current : 0
    if (onList) return () => { listScroll.current = el.scrollTop }
  }, [onList])

  const results = useMemo(() => (items ? filterLibrary(items, filter) : []), [items, filter])
  useEffect(() => setShown(PAGE), [filter])

  const set = (patch: Partial<LibraryFilter>) => setFilter(f => ({ ...f, ...patch }))

  const pick = (x: ExerciseSummary) => {
    if (added.includes(x.id)) { setMsg(`${x.name} is already on this day.`); setView({ kind: 'list' }); return }
    onPick?.(x)
    setAdded(a => [...a, x.id])
    setMsg(`Added ${x.name}.`)
    setView({ kind: 'list' })
  }

  const removeCustom = async (x: ExerciseSummary) => {
    if (!armed) { setArmed(true); return }
    setArmed(false)
    try { await deleteCustomExercise(x.id); await refresh(); setMsg(`Deleted ${x.name}.`); setView({ kind: 'list' }) }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)) }
  }

  const header = (close: () => void) => (
    <div className="overlay-head" data-grab>
      {view.kind === 'list'
        ? <button type="button" className="linkbtn" onClick={close}>{mode === 'pick' ? 'Done' : 'Close'}</button>
        : <button type="button" className="linkbtn" onClick={() => { setArmed(false); setView({ kind: 'list' }) }}><ChevronLeft {...IC} />Back</button>}
      <div className="overlay-title">
        {view.kind === 'list' ? title : view.kind === 'create' ? 'New exercise' : view.kind === 'edit' ? 'Edit exercise' : view.x.name}
      </div>
      <span className="overlay-spacer" />
    </div>
  )

  return (
    <Sheet variant="full" label={title} onClose={onClose}>{close => (<>
      {header(close)}
      <div className="overlay-body" ref={body}>
      <motion.div className="overlay-page" key={view.kind === 'list' ? 'list' : 'sub'}
        initial={{ x: view.kind === 'list' ? -28 : 28, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0, duration: 0.32 }}>
        {view.kind === 'list' && (
          <>
            <input className="text search" type="search" placeholder={`Search ${items ? items.length : ''} exercises`} aria-label="Search exercises"
              value={filter.query} onChange={e => set({ query: e.target.value })} autoFocus={mode === 'pick'} />
            <div className="chips scroll" role="group" aria-label="Muscle group">
              <button type="button" className="chip" aria-pressed={!filter.group} onClick={() => set({ group: null })}>All</button>
              {MUSCLE_GROUPS.map(g => (
                <button key={g.label} type="button" className="chip" aria-pressed={filter.group === g.label} onClick={() => set({ group: filter.group === g.label ? null : g.label })}>{g.label}</button>
              ))}
            </div>
            <div className="filter-row">
              <select className="text compact" aria-label="Equipment" value={filter.equipment ?? ''} onChange={e => set({ equipment: e.target.value || null })}>
                <option value="">Any equipment</option>
                {EQUIPMENT.map(x => <option key={x}>{x}</option>)}
              </select>
              <button type="button" className="chip" aria-pressed={filter.mineOnly} onClick={() => set({ mineOnly: !filter.mineOnly })}>My exercises</button>
              <button type="button" className="linkbtn small" onClick={() => setView({ kind: 'create' })}>+ New exercise</button>
            </div>
            {msg && <p className="status left" role="status">{msg}</p>}
            {error && <p className="error">{error}</p>}
            {!items && !error && <p className="note">Loading the library…</p>}
            {items && results.length === 0 && (
              <div className="empty">
                No exercises match. {filter.mineOnly ? "You haven't made any yet." : 'Try fewer words or a different filter'}{' '}
                <button type="button" className="linkbtn" onClick={() => setView({ kind: 'create' })}>Create your own</button>
              </div>
            )}
            <ul className="exlist">
              {results.slice(0, shown).map(x => (
                <li key={x.id}>
                  <button type="button" className="exrow" onClick={() => { setMsg(''); setView({ kind: 'detail', x }) }}>
                    <span className="exrow-name">{x.name}{x.source === 'custom' && <span className="badge">Yours</span>}</span>
                    <span className="exrow-meta">{muscleList(x.primary_muscles)} · {x.equipment}</span>
                  </button>
                  {mode === 'pick' && (
                    <button type="button" className={'addbtn' + (added.includes(x.id) ? ' done' : '')} aria-label={`Add ${x.name}`} onClick={() => pick(x)}>
                      {added.includes(x.id) ? <Check {...IC} /> : <Plus {...IC} />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {results.length > shown && (
              <button type="button" className="btn ghost wide" onClick={() => setShown(n => n + PAGE)}>Show more ({results.length - shown} left)</button>
            )}
          </>
        )}

        {view.kind === 'detail' && (
          <>
            <ExerciseDetail summary={view.x} />
            <div className="row-actions">
              {view.x.source === 'custom' && (
                <>
                  <button type="button" className={'btn ghost' + (armed ? ' danger' : '')} onClick={() => removeCustom(view.x)}>{armed ? 'Tap again to delete' : 'Delete'}</button>
                  <button type="button" className="btn ghost" onClick={async () => setView({ kind: 'edit', x: await getExercise(view.x.id) })}>Edit</button>
                </>
              )}
              {mode === 'pick' && <button type="button" className="btn" onClick={() => pick(view.x)}>Add to day</button>}
            </div>
          </>
        )}

        {(view.kind === 'create' || view.kind === 'edit') && (
          <CustomExerciseForm uid={uid} initial={view.kind === 'edit' ? view.x : undefined}
            onCancel={() => setView({ kind: 'list' })}
            onSaved={async x => {
              await refresh()
              setMsg(view.kind === 'edit' ? `Saved ${x.name}.` : `Created ${x.name}.`)
              if (mode === 'pick' && view.kind === 'create') pick(x)
              else setView({ kind: 'detail', x })
            }} />
        )}
      </motion.div>
      </div>
    </>)}
    </Sheet>
  )
}
