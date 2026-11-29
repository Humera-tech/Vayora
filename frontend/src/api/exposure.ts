/** API: GET /exposure — personal pollution exposure for the last and next 24 hours. */
import { api } from './client'
import type { AqiCategory } from '../utils/aqiColors'

export type ExposureProfile = 'office' | 'student' | 'outdoor' | 'sensitive'

export interface ExposureBlock {
  avg_aqi: number | null
  category: AqiCategory | null
  /** Hours per CPCB category (all six, Good → Severe). */
  hours: Record<AqiCategory, number>
  hours_total: number
  /** Average AQI × outdoor hours (AQI-hours). */
  outdoor_exposure: number | null
}

export interface ExposureTip {
  kind: 'best_time' | 'mask' | 'purifier' | 'windows'
  text: string
  link: string | null
}

export interface Exposure {
  station: { id: number; name: string }
  inactive: boolean
  mode: 'live' | 'replay'
  issued_at: string | null
  reference_time: string
  profile: ExposureProfile
  profile_label: string
  outdoor_hours: number
  last24: ExposureBlock
  next24: ExposureBlock & { peak_aqi: number | null; peak_time: string | null }
  prev24_avg_aqi: number | null
  change_vs_yesterday_pct: number | null
  dominant: { category: AqiCategory; hours: number } | null
  /** Rough estimate for awareness only (Berkeley Earth rule of thumb). Null without PM2.5 data. */
  cigarettes: { value: number; pm25_mean: number; hours: number } | null
  tips: ExposureTip[]
  profiles: { id: ExposureProfile; label: string; outdoor_hours: number }[]
}

export async function getExposure(stationId: number, profile: ExposureProfile, signal?: AbortSignal): Promise<Exposure> {
  const { data } = await api.get<Exposure>('/exposure', { params: { station_id: stationId, profile }, signal })
  return data
}
