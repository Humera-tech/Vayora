/** API: GET /forecast/{station_id} and GET /forecast/{station_id}/history. */
import { api } from './client'
import type { ForecastResponse, Reading } from '../types'

export async function getForecast(stationId: number, signal?: AbortSignal): Promise<ForecastResponse> {
  const { data } = await api.get<ForecastResponse>(`/forecast/${stationId}`, { signal })
  return data
}

export async function getForecastHistory(stationId: number, hours = 24, signal?: AbortSignal): Promise<Reading[]> {
  const { data } = await api.get<Reading[]>(`/forecast/${stationId}/history`, { params: { hours }, signal })
  return data
}
