/**
 * Single source of truth for CPCB AQI categories + colours, used everywhere.
 * Bands: 0–50 Good, 51–100 Satisfactory, 101–200 Moderate, 201–300 Poor,
 *        301–400 Very Poor, 401–500 Severe.
 * These colours are deliberately separate from the Vayora brand palette.
 */

export type AqiCategory = 'Good' | 'Satisfactory' | 'Moderate' | 'Poor' | 'Very Poor' | 'Severe'

export interface AqiBand {
  category: AqiCategory
  min: number
  max: number
  color: string
}

export const AQI_BANDS: readonly AqiBand[] = [
  { category: 'Good', min: 0, max: 50, color: '#00B050' },
  { category: 'Satisfactory', min: 51, max: 100, color: '#92D050' },
  { category: 'Moderate', min: 101, max: 200, color: '#FFD700' },
  { category: 'Poor', min: 201, max: 300, color: '#FF9900' },
  { category: 'Very Poor', min: 301, max: 400, color: '#FF0000' },
  { category: 'Severe', min: 401, max: 500, color: '#7E0023' },
] as const

export const AQI_COLORS: Record<AqiCategory, string> = Object.fromEntries(
  AQI_BANDS.map((b) => [b.category, b.color]),
) as Record<AqiCategory, string>

export function getAqiBand(aqi: number): AqiBand {
  const value = Math.max(0, Math.round(aqi))
  return AQI_BANDS.find((b) => value <= b.max) ?? AQI_BANDS[AQI_BANDS.length - 1]
}

export function getAqiCategory(aqi: number): AqiCategory {
  return getAqiBand(aqi).category
}

export function getAqiColor(aqi: number): string {
  return getAqiBand(aqi).color
}
