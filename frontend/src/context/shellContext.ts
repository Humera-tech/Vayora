import { createContext } from 'react'
import type { ApiResource } from '../hooks/useApiResource'
import type { StationOverview } from '../types'

/** Shared by everything inside the app shell (sidebar, top bar, palette, pages). */
export interface ShellContextValue {
  /** GET /stations/overview, loaded once by the shell. */
  overview: ApiResource<StationOverview[]>
  /** Last picked → home → first station; null while loading or if there are none. */
  selected: StationOverview | null
  selectStation: (id: number) => void
  openPalette: () => void
}

export const ShellContext = createContext<ShellContextValue | null>(null)
