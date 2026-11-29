/**
 * API: GET /alerts (active Very Poor / Severe alerts from the latest forecasts).
 * TODO (later phase): POST/DELETE /subscriptions.
 */
import { api } from './client'
import type { AlertsResponse } from '../types'

export async function getAlerts(signal?: AbortSignal): Promise<AlertsResponse> {
  const { data } = await api.get<AlertsResponse>('/alerts', { signal })
  return data
}
