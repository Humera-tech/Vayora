/** API: GET /model/metrics (headline accuracy of the forecast model). */
import { api } from './client'
import type { ModelMetrics } from '../types'

export async function getModelMetrics(signal?: AbortSignal): Promise<ModelMetrics> {
  const { data } = await api.get<ModelMetrics>('/model/metrics', { signal })
  return data
}

// --- Live performance (forecast_log) ------------------------------------------------

export interface LiveMetricBlock {
  verified: number
  mae: number | null
  /** AQI at issue time, on the same rows. */
  persistence_mae: number | null
  skill_pct: number | null
  /** Share of actuals inside P10–P90. */
  coverage: number | null
  severe_hits: number
  severe_misses: number
  false_alarms: number
  severe_hit_rate: number | null
  /** False alarms / Severe warnings. */
  false_alarm_rate: number | null
}

export interface LiveMetrics {
  days: number
  logged: number
  latest_issue: string | null
  window_start: string | null
  window_end: string | null
  issues: number
  overall: LiveMetricBlock
  by_horizon: (LiveMetricBlock & { block: string })[]
  by_station: (LiveMetricBlock & { station_id: number; name: string })[]
}

export interface LiveSeriesPoint {
  issued_at: string
  target_ts: string
  p10: number
  p50: number
  p90: number
  actual: number | null
}

export interface LiveSeries {
  lead_h: number
  window_start: string | null
  window_end: string | null
  points: LiveSeriesPoint[]
  verified: number
  mae: number | null
}

export async function getLiveMetrics(days = 7, signal?: AbortSignal): Promise<LiveMetrics> {
  const { data } = await api.get<LiveMetrics>('/model/live-metrics', { params: { days }, signal })
  return data
}

export async function getLiveSeries(stationId: number, leadH: number, signal?: AbortSignal): Promise<LiveSeries> {
  const { data } = await api.get<LiveSeries>('/model/live-series', { params: { station_id: stationId, lead_h: leadH }, signal })
  return data
}
