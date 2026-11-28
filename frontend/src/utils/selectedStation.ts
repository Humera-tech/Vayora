/**
 * The station the user last picked, shared by the dashboard, the top-bar air pulse and
 * the forecast page. It lives in localStorage under the same key the forecast page uses
 * (pages/app/Forecast.tsx STORAGE_KEY), so all three agree.
 *
 * useSelectedStationId re-reads storage on every render and on change events, so a
 * choice made on the forecast page shows up as soon as the user navigates.
 */
import { useSyncExternalStore } from 'react'
import type { Station } from '../types'

const KEY = 'vayora-forecast-station' // must match pages/app/Forecast.tsx
const EVENT = 'vayora:selected-station'

function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function parse(raw: string | null): number | null {
  const v = Number(raw)
  return raw && Number.isInteger(v) && v > 0 ? v : null
}

export function writeSelectedStation(id: number) {
  try {
    localStorage.setItem(KEY, String(id))
  } catch {
    /* storage unavailable: the choice just won't persist */
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useSelectedStationId(): number | null {
  return parse(useSyncExternalStore(subscribe, read, () => null))
}

/** Same order as the forecast page: last picked → home station → first station. */
export function resolveStation(stations: readonly Station[], chosen: number | null, home: number | null): Station | null {
  for (const id of [chosen, home]) {
    const hit = id !== null ? stations.find((s) => s.id === id) : undefined
    if (hit) return hit
  }
  return stations[0] ?? null
}

/** URL that opens the forecast for a station (the query re-mounts the page if it's already open). */
export function forecastPathFor(id: number): string {
  return `/app/forecast?station=${id}`
}
