/** API: GET /route/compare — route alternatives ranked by estimated pollution exposure. */
import { api } from './client'
import type { AqiCategory } from '../utils/aqiColors'

export type TravelMode = 'walk' | 'bike' | 'drive'

export interface RouteOption {
  id: number
  /** [[lat, lon], ...] */
  geometry: [number, number][]
  distance_m: number
  duration_s: number
  avg_aqi: number
  category: AqiCategory | null
  /** Highest segment AQI along the trip. */
  max_aqi: number
  /** Trip minutes per AQI category. */
  minutes_by_category: Partial<Record<AqiCategory, number>>
  /** AQI × minutes. */
  exposure: number
  /** AQI-hours. */
  exposure_index: number
  pct_less_than_fastest: number
  extra_min_vs_fastest: number
  is_fastest: boolean
  is_cleanest: boolean
}

export interface RouteCompare {
  mode: 'live' | 'replay'
  issued_at: string | null
  reference_time: string
  depart_in_h: number
  depart_at: string
  travel_mode: TravelMode
  /** OSRM failed: a single straight-line estimate. */
  fallback: boolean
  error: string | null
  notes: string[]
  /** Cleanest first. */
  routes: RouteOption[]
  tip: { depart_in_h: number; depart_at: string; pct_less: number; avg_aqi: number; category: AqiCategory } | null
}

export interface LatLng {
  lat: number
  lon: number
}

export async function compareRoutes(
  params: { from: LatLng; to: LatLng; mode: TravelMode; depart_in_h: number },
  signal?: AbortSignal,
): Promise<RouteCompare> {
  const { data } = await api.get<RouteCompare>('/route/compare', {
    params: {
      from_lat: params.from.lat,
      from_lon: params.from.lon,
      to_lat: params.to.lat,
      to_lon: params.to.lon,
      mode: params.mode,
      depart_in_h: params.depart_in_h,
    },
    signal,
    timeout: 25000, // OSRM (8 s) + exposure for several departure hours
  })
  return data
}
