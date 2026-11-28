/**
 * Shared TypeScript types (User, Station, Ward, Forecast, Alert, Report, ...).
 * Auth types match the backend schemas (app/schemas/auth.py, app/schemas/user.py).
 */
import type { AqiCategory } from '../utils/aqiColors'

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
