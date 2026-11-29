/**
 * Shared TypeScript types (User, Station, Ward, Forecast, Alert, Report, ...).
 * Auth types match the backend schemas (app/schemas/auth.py, app/schemas/user.py).
 */
import type { AqiCategory } from '../utils/aqiColors'
import type { DataStatus } from '../utils/dataStatus'

export type Role = 'citizen' | 'school' | 'hospital' | 'commuter' | 'farmer' | 'admin'

export interface User {
  id: number
  full_name: string
  email: string
  role: Role
  home_station_id: number | null
  created_at: string
}

export interface AuthResponse {
  access_token: string
  token_type: 'bearer'
  user: User
}

export interface MessageResponse {
  message: string
}

// --- Stations & forecast (app/schemas/station.py, app/schemas/forecast.py) ---

export type Agency = 'CPCB' | 'DPCC' | 'IITM'

export interface Station {
  id: number
  code: string
  name: string
  lat: number
  lon: number
  agency: Agency
  /** Latest observation; null when the station has no readings yet. */
  latest_aqi: number | null
  latest_ts: string | null
  category: AqiCategory | null
  color: string | null
  /** Live pipeline status; null = not live data (seed or replay). */
  data_status?: DataStatus | null
}

export interface ForecastPoint {
  target_ts: string
  p10: number
  p50: number
  p90: number
  /** Category of P50. */
  category: AqiCategory
  /** P(AQI > 300): Very Poor or worse. */
  prob_very_poor: number
  /** P(AQI > 400). */
  prob_severe: number
}

export interface RiskWindow {
  start: string
  /** Exclusive: one hour after the last risky hour. */
  end: string
  /** 'Very Poor' means Very Poor or worse. */
  category: Extract<AqiCategory, 'Very Poor' | 'Severe'>
  probability: number
}

export interface ForecastSummary {
  current_aqi: number | null
  peak_aqi: number | null
  peak_time: string | null
  worst_category: AqiCategory | null
  risk_window: RiskWindow | null
}

export interface ForecastResponse {
  station: Station
  /** Null when the station has no forecast yet (points is then empty). */
  issued_at: string | null
  /** 'replay': a past forecast shown against what actually happened. */
  mode: 'live' | 'replay'
  points: ForecastPoint[]
  summary: ForecastSummary
  /** Observed readings in (issued_at, issued_at + 72 h]. Usually empty in live mode. */
  actuals: Reading[]
}

export interface Reading {
  ts: string
  aqi: number
  pm25: number | null
  pm10: number | null
  category: AqiCategory
}

// --- Complaints (app/schemas/complaint.py) ---

export type ComplaintType = 'garbage_burning' | 'construction_dust' | 'industrial_emission' | 'vehicle_smoke' | 'other'
export type ComplaintStatus = 'received' | 'in_progress' | 'resolved' | 'rejected'

export interface Complaint {
  id: number
  type: ComplaintType
  description: string
  lat: number
  lon: number
  address: string | null
  nearest_station: { id: number; name: string } | null
  status: ComplaintStatus
  admin_note: string | null
  created_at: string
  updated_at: string
  /** Relative to the API root; fetch it with the auth header (see AuthedImage). */
  photo_url: string
}

export interface AdminComplaint extends Complaint {
  reporter: { id: number; full_name: string; email: string }
}

// --- Dashboard (GET /stations/overview, /model/metrics, /admin/complaints/summary) ---

export interface SparkPoint {
  ts: string
  aqi: number
}

export interface StationOverview {
  station: Station
  issued_at: string | null
  mode: 'live' | 'replay'
  /** Readings in the 24 h up to the issue time. */
  history: SparkPoint[]
  /** First 24 h of the forecast (P50). */
  forecast: SparkPoint[]
}

export interface SplitMetrics {
  rows: number | null
  severe_hours: number | null
  mae: number | null
  persistence_mae: number | null
  skill_vs_persistence: number | null
  severe_hit_rate: number | null
  false_alarm_rate: number | null
  category_accuracy: number | null
  coverage_p10_p90: number | null
}

export interface ModelMetrics {
  available: boolean
  trained_at?: string | null
  test?: SplitMetrics | null
  holdout?: SplitMetrics | null
  calibration_k?: number | null
  calibrated_test_coverage?: number | null
  /** Core stations, by horizon block ("1-24h", "25-48h", "49-72h"). */
  test_by_horizon?: (SplitMetrics & { block: string })[]
  test_by_station?: (SplitMetrics & { code: string; name: string; low_confidence: boolean })[]
  train_only_stations?: { code: string; name: string }[]
}

export type ComplaintSummary = Record<ComplaintStatus | 'total', number>

// --- SOS (app/schemas/sos.py) ---

export interface TrustedContact {
  id: number
  name: string
  /** E.164, e.g. "+919876543210". */
  phone: string
  relation: string | null
  created_at: string
}

export interface ShareLink {
  name: string
  url: string
}

export interface SosResult {
  id: number
  message: string
  whatsapp_links: ShareLink[]
  sms_links: ShareLink[]
  location_included: boolean
  nearest_station: { id: number; name: string } | null
  aqi: number | null
  category: AqiCategory | null
  created_at: string
}

export interface SosHistoryItem {
  id: number
  created_at: string
  lat: number | null
  lon: number | null
  accuracy_m: number | null
  nearest_station: { id: number; name: string } | null
  aqi: number | null
  category: AqiCategory | null
  message: string
  /** 'prepared' = links made, sent from the user's phone; 'sent' only on old events. */
  status: 'prepared' | 'sent'
}

// --- Map (GET /map/surface) ---

export type MapOffset = 0 | 24 | 48 | 72

export interface SurfaceCell {
  lat: number
  lon: number
  aqi: number
  /** 1 within 5 km of a station, fading to 0 at 12 km. */
  confidence: number
}

export interface MapStation {
  id: number
  code: string
  name: string
  lat: number
  lon: number
  aqi: number | null
  category: AqiCategory | null
  color: string | null
  p_severe_at: number | null
  p_severe_max_72h: number | null
  issued_at: string | null
  /** 'stale' / 'no_data': aqi is null and the station is left out of the surface. */
  data_status?: DataStatus | null
}

export interface MapSurface {
  offset_h: MapOffset
  valid_at: string | null
  grid: { lat_min: number; lat_max: number; lon_min: number; lon_max: number; rows: number; cols: number; cell_km: number }
  /** Row-major: north→south, then west→east. */
  cells: SurfaceCell[]
  stations: MapStation[]
}

// --- Alerts (GET /alerts) ---

export interface AqiAlert {
  id: string
  station: { id: number; code: string; name: string }
  /** 'Very Poor' means Very Poor or worse. */
  category: 'Severe' | 'Very Poor'
  start: string
  /** Exclusive. */
  end: string
  max_probability: number
  peak_p50: number
  peak_time: string
  issued_at: string
  mode: 'live' | 'replay'
}

export interface AlertsResponse {
  issued_at: string | null
  mode: 'live' | 'replay'
  alerts: AqiAlert[]
}
