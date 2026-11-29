import { createContext } from 'react'
import type { ApiResource } from '../hooks/useApiResource'
import type { AlertsResponse, StationOverview } from '../types'

/** Shared by everything inside the app shell (sidebar, top bar, palette, pages). */
export interface ShellContextValue {
  /** GET /stations/overview, loaded once by the shell. */
  overview: ApiResource<StationOverview[]>
  /** Last picked → home → first station; null while loading or if there are none. */
  selected: StationOverview | null
  selectStation: (id: number) => void
  /** GET /alerts, loaded once by the shell (bell badge, dashboard, alerts page). */
  alerts: ApiResource<AlertsResponse>
  openPalette: () => void
}

export const ShellContext = createContext<ShellContextValue | null>(null)
