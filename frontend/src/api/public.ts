/** API: public, no-login endpoint used by the landing page. */
import { api } from './client'
import type { AqiCategory } from '../utils/aqiColors'

export interface LandingStation {
  name: string
  aqi: number
  category: AqiCategory
}

export interface FeaturedStation {
  name: string
  aqi: number | null
  category: AqiCategory | null
  sparkline_p50: number[]
  p10: number[]
  p90: number[]
  risk_category: 'Severe' | 'Very Poor' | null
  risk_probability: number | null
  risk_text: string
  /** Risk window as indices into the 72-hour arrays (end exclusive). */
  risk_start_h: number | null
  risk_end_h: number | null
}

export interface SpreadSnapshot {
  ts: string
  city_aqi: number
  stations: LandingStation[]
}

export interface ReplayStory {
  name: string
  issued_at: string
  aqi_now: number | null
  category_now: AqiCategory | null
  prob_severe: number
  peak_actual: number
  peak_actual_ts: string
  hours_to_peak: number
  p10: number[]
  p50: number[]
  p90: number[]
  actual: (number | null)[]
}

export interface LandingMetrics {
  test_mae: number | null
  persistence_mae: number | null
  skill_pct: number | null
  severe_hit_rate: number | null
  false_alarm_rate: number | null
  persistence_false_alarm_rate: number | null
  coverage: number | null
}

export interface LandingData {
  stations: LandingStation[]
  featured: FeaturedStation[]
  mode: 'live' | 'replay' | 'sample'
  issued_at: string | null
  spread: SpreadSnapshot | null
  story: ReplayStory | null
  metrics: LandingMetrics | null
}

export async function getLanding(signal?: AbortSignal): Promise<LandingData> {
  const { data } = await api.get<LandingData>('/public/landing', { signal })
  return data
}
