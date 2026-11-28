/**
 * RiskCallout — "68% chance of Severe on Thu, 02:00–08:00" when the backend's risk
 * window has probability >= 0.5; otherwise a calm message.
 */
import type { RiskWindow } from '../../types'
import { AQI_COLORS, type AqiCategory } from '../../utils/aqiColors'
import { formatPercent, formatWindow } from '../../utils/formatters'

const RISK_THRESHOLD = 0.5

interface RiskCalloutProps {
  risk: RiskWindow | null
  worstCategory: AqiCategory | null
}

export default function RiskCallout({ risk, worstCategory }: RiskCalloutProps) {
  if (risk && risk.probability >= RISK_THRESHOLD) {
    const color = AQI_COLORS[risk.category]
    const what = risk.category === 'Severe' ? 'Severe' : 'Very Poor or worse'
    return (
      <div
        role="status"
        className="relative overflow-hidden rounded-2xl border px-5 py-4 sm:px-6"
        style={{ borderColor: `${color}70`, backgroundColor: `${color}14` }}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} />
        <p className="eyebrow">Risk ahead</p>
        <p className="mt-1.5 font-display text-2xl leading-snug font-medium text-ink">
          {formatPercent(risk.probability)} chance of {what} on {formatWindow(risk.start, risk.end)}
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          Times are IST. Plan indoor time for those hours and see the recommended actions below.
        </p>
      </div>
    )
  }

  return (
    <div role="status" className="rounded-2xl border border-line/70 bg-base/40 px-5 py-4 sm:px-6">
      <p className="eyebrow">Outlook</p>
      <p className="mt-1.5 font-display text-2xl leading-snug font-medium text-ink">
        No Very Poor or Severe spells are likely in the next 72 hours.
      </p>
      {worstCategory && (
        <p className="mt-1 text-sm text-ink-muted">
          At its worst the air is expected to be {worstCategory}. The suggestions below match that level.
        </p>
      )}
    </div>
  )
}
