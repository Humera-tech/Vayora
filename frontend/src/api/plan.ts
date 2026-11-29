/** API: GET /plan/best-times — best and worst windows for an outdoor activity. */
import { api } from './client'
import type { ForecastPoint } from '../types'
import type { AqiCategory } from '../utils/aqiColors'

export type Activity = 'walk' | 'commute' | 'kids' | 'event'
export type PlanDuration = 0.5 | 1 | 2
export type PlanRange = 24 | 48 | 72

export interface PlanWindow {
  start: string
  /** Exclusive. */
  end: string
  mean_aqi: number
  category: AqiCategory
  max_prob_very_poor: number
  max_prob_severe: number
  /** Mean AQI at or below the activity's threshold. */
  ok: boolean
}

export interface BestTimes {
  station: { id: number; name: string }
  issued_at: string | null
  mode: 'live' | 'replay'
  reference_time: string
  activity: Activity
  activity_label: string
  duration_h: number
  hours: number
  threshold: number
  advice: string
  daytime_only: boolean
  daytime_fallback: boolean
  best: PlanWindow[]
  worst: PlanWindow | null
  points: ForecastPoint[]
}

export async function getBestTimes(
  params: { station_id: number; duration_h: PlanDuration; hours: PlanRange; activity: Activity },
  signal?: AbortSignal,
): Promise<BestTimes> {
  const { data } = await api.get<BestTimes>('/plan/best-times', { params, signal })
  return data
}
