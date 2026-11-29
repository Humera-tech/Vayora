/** API: admin live-data refresh (POST starts it, GET reports progress). */
import { api } from './client'

export interface RefreshStatus {
  running: boolean
  trigger: 'schedule' | 'manual' | null
  last_started: string | null
  last_finished: string | null
  last_ok: boolean | null
  last_message: string | null
  issued_at: string | null
  /** True when the hourly job is on (LIVE_MODE=true). */
  scheduled: boolean
  next_run: string | null
}

export async function getRefreshStatus(signal?: AbortSignal): Promise<RefreshStatus> {
  const { data } = await api.get<RefreshStatus>('/admin/refresh-forecast', { signal })
  return data
}

export async function startRefresh(): Promise<RefreshStatus> {
  const { data } = await api.post<RefreshStatus>('/admin/refresh-forecast')
  return data
}
