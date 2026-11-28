/**
 * One-sentence "air briefing" built from a forecast response, e.g.
 * "Air at Jahangirpuri is Poor now and likely to turn Severe by Fri 23:00 (87%)."
 */
import type { ForecastResponse } from '../types'
import { AQI_BANDS, getAqiCategory, type AqiCategory } from './aqiColors'
import { formatDayTime, formatPercent, istHour } from './formatters'

const rank = (c: AqiCategory) => AQI_BANDS.findIndex((b) => b.category === c)

export function greeting(now: number): string {
  const h = istHour(now)
  if (h >= 5 && h < 12) return 'Good morning'
  if (h >= 12 && h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function briefingSentence(f: ForecastResponse): string {
  const { station, summary, points } = f
  const name = station.name
  const now = summary.current_aqi != null ? getAqiCategory(summary.current_aqi) : null

  if (now == null && points.length === 0) return `There's no recent data for ${name} yet.`
  const opening = now ? `Air at ${name} is ${now} now` : `There's no current reading at ${name}`

  const risk = summary.risk_window
  if (risk) {
    const label = risk.category === 'Severe' ? 'Severe' : 'Very Poor or worse'
    const pct = formatPercent(risk.probability)
    if (now && rank(now) >= rank(risk.category)) {
      return `${opening} and likely to stay ${label} until ${formatDayTime(risk.end)} (${pct}).`
    }
    return `${opening} and likely to turn ${label} by ${formatDayTime(risk.start)} (${pct}).`
  }

  if (summary.peak_aqi != null && summary.peak_time) {
    const peak = getAqiCategory(summary.peak_aqi)
    if (!now || rank(peak) > rank(now)) {
      return `${opening}, rising to ${peak} around ${formatDayTime(summary.peak_time)} (AQI ${Math.round(summary.peak_aqi)}).`
    }
    return `${opening}, and should stay at ${summary.worst_category ?? peak} or better for the next 72 hours.`
  }
  return `${opening}. No forecast is available yet.`
}
