/** API: GET /map/surface (station values + interpolated AQI grid at an offset). */
import { api } from './client'
import type { MapOffset, MapSurface } from '../types'

export async function getMapSurface(offset: MapOffset, signal?: AbortSignal): Promise<MapSurface> {
  const { data } = await api.get<MapSurface>('/map/surface', { params: { offset_h: offset }, signal })
  return data
}
