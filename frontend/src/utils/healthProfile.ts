/**
 * Health profile — PRIVATE, device-only. The selected conditions and the "include in
 * SOS" choice live in localStorage and are never sent to the Vayora server.
 */
import { useSyncExternalStore } from 'react'

export type Condition = 'asthma' | 'copd' | 'heart' | 'pregnancy' | 'elderly' | 'children' | 'diabetes'

export const CONDITIONS: readonly { id: Condition; label: string; short: string }[] = [
  { id: 'asthma', label: 'Asthma', short: 'asthma' },
  { id: 'copd', label: 'COPD / lung disease', short: 'COPD / lung disease' },
  { id: 'heart', label: 'Heart disease', short: 'heart disease' },
  { id: 'pregnancy', label: 'Pregnancy', short: 'pregnancy' },
  { id: 'elderly', label: 'Elderly (65+)', short: 'older adults' },
  { id: 'children', label: 'Young children', short: 'young children' },
  { id: 'diabetes', label: 'Diabetes', short: 'diabetes' },
]

const KEY = 'vayora-health-profile'

interface Profile {
  conditions: Condition[]
  includeInSos: boolean
}

const VALID = new Set<string>(CONDITIONS.map((c) => c.id))

function read(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Profile> | null
    return {
      conditions: (raw?.conditions ?? []).filter((c): c is Condition => VALID.has(c)),
      includeInSos: raw?.includeInSos === true,
    }
  } catch {
    return { conditions: [], includeInSos: false }
  }
}

let profile = read()
const listeners = new Set<() => void>()

function save(next: Profile) {
  profile = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  // Keep tabs in sync.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      profile = read()
      cb()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function useHealthProfile() {
  const p = useSyncExternalStore(subscribe, () => profile, () => profile)
  return {
    conditions: p.conditions,
    includeInSos: p.includeInSos,
    toggle(c: Condition) {
      const has = p.conditions.includes(c)
      save({ ...p, conditions: has ? p.conditions.filter((x) => x !== c) : [...p.conditions, c] })
    },
    clear() {
      save({ ...p, conditions: [] })
    },
    setIncludeInSos(v: boolean) {
      save({ ...p, includeInSos: v })
    },
  }
}

export function conditionLabels(conditions: readonly Condition[]): string[] {
  return CONDITIONS.filter((c) => conditions.includes(c.id)).map((c) => c.label)
}
