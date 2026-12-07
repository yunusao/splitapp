import { useEffect, useState } from 'react'
import type { SetEntry } from './types'

/** Sets typed during a workout live on this device until "Finish workout" saves them. */
export type Draft = { dayId: string | null; sets: Record<string, SetEntry[]> }

const key = (uid: string) => `split:draft:${uid}`
const empty = (): Draft => ({ dayId: null, sets: {} })

function load(uid: string): Draft {
  try {
    const raw = localStorage.getItem(key(uid))
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty()
  } catch {
    return empty()
  }
}

export function useDraft(uid: string) {
  const [draft, setDraft] = useState<Draft>(() => load(uid))
  useEffect(() => {
    try { localStorage.setItem(key(uid), JSON.stringify(draft)) } catch { /* storage blocked */ }
  }, [uid, draft])
  return [draft, setDraft] as const
}

export function clearDraft(uid: string) {
  try { localStorage.removeItem(key(uid)) } catch { /* storage blocked */ }
}
