/**
 * Live-data status of a station (set by the backend's live pipeline).
 * 'live' | 'stale' | 'no_data'; null = not live data (mock seed or replay demo).
 */
import { formatTime } from './formatters'

export type DataStatus = 'live' | 'stale' | 'no_data'

/** Stale / no-data stations: show no value, grey marker, "No recent data". */
export function isInactive(s: { data_status?: DataStatus | null } | null | undefined): boolean {
  return s?.data_status === 'stale' || s?.data_status === 'no_data'
}

/** "Live · updated 14:00 IST" */
export function liveLabel(issuedAt: string): string {
  return `Live · updated ${formatTime(issuedAt)} IST`
}
