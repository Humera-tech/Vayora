/** API: GET /stations (latest AQI per station) and GET /stations/overview (dashboard tiles). */
import { api } from './client'
import type { Station, StationOverview } from '../types'

export async function getStations(signal?: AbortSignal): Promise<Station[]> {
  const { data } = await api.get<Station[]>('/stations', { signal })
  return data
}

export async function getStationsOverview(signal?: AbortSignal): Promise<StationOverview[]> {
  const { data } = await api.get<StationOverview[]>('/stations/overview', { signal })
  return data
}
