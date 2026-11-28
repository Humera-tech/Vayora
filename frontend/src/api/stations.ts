/** API: GET /stations (every station with its latest AQI). */
import { api } from './client'
import type { Station } from '../types'

export async function getStations(signal?: AbortSignal): Promise<Station[]> {
  const { data } = await api.get<Station[]>('/stations', { signal })
  return data
}
