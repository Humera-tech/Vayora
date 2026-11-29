/** API: municipal console (admin only) — GRAP countdown and hotspot ranking. */
import { api } from './client'
import type { ComplaintStatus, ComplaintType } from '../types'
import type { AqiCategory } from '../utils/aqiColors'

export type GrapStage = 'I' | 'II' | 'III' | 'IV'

export interface GrapHour {
  target_ts: string
  mean_p50: number
  stage: GrapStage | null
  prob: Record<GrapStage, number>
  stations: number
}

export interface GrapEscalation {
  stage: GrapStage
  threshold: number
  likely_at: string | null
  hours_until: number | null
  prob_at: number | null
  max_prob: number | null
  max_prob_at: string | null
  above_current: boolean
}

export interface Grap {
  mode: 'live' | 'replay'
  issued_at: string | null
  reference_time: string
  thresholds: { stage: GrapStage; above: number }[]
  measures: Record<GrapStage, string[]>
  current: { city_aqi: number | null; category: AqiCategory | null; stage: GrapStage | null; stations: number }
  next: GrapEscalation | null
  escalations: GrapEscalation[]
  peak: { target_ts: string; mean_p50: number; stage: GrapStage | null } | null
  hours: GrapHour[]
  drivers: { station_id: number; name: string; p50_at_peak: number; above_city: number; max_p50_72h: number; max_prob_severe: number }[]
}

export interface Hotspot {
  rank: number
  station_id: number
  name: string
  lat: number
  lon: number
  aqi_now: number | null
  peak_p50: number | null
  peak_time: string | null
  peak_category: AqiCategory | null
  max_prob_severe: number
  hours_above_300: number
  risk_score: number
  risk_level: 'high' | 'elevated' | 'moderate'
  complaints: {
    total: number
    open: number
    by_type: Partial<Record<ComplaintType, number>>
    by_status: Partial<Record<ComplaintStatus, number>>
  }
  actions: string[]
}

export interface Hotspots {
  mode: 'live' | 'replay'
  issued_at: string | null
  reference_time: string
  radius_m: number
  complaint_days: number
  hotspots: Hotspot[]
}

export async function getGrap(signal?: AbortSignal): Promise<Grap> {
  const { data } = await api.get<Grap>('/admin/grap', { signal })
  return data
}

export async function getHotspots(signal?: AbortSignal): Promise<Hotspots> {
  const { data } = await api.get<Hotspots>('/admin/hotspots', { signal })
  return data
}
