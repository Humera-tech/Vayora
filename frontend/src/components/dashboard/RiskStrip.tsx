/**
 * RiskStrip — the next 72 hours as thin segments coloured by the P50 category.
 * Day labels sit at IST midnights; the risk window is raised and bracketed.
 * Hover or focus + ←/→ shows the hour and AQI.
 */
import { useState, type KeyboardEvent } from 'react'
import type { ForecastPoint, RiskWindow } from '../../types'
import { AQI_COLORS } from '../../utils/aqiColors'
import { formatDayTime, formatPercent, formatWeekday, istHour } from '../../utils/formatters'

interface RiskStripProps {
  points: ForecastPoint[]
  risk: RiskWindow | null
}

export default function RiskStrip({ points, risk }: RiskStripProps) {
  const [hover, setHover] = useState<number | null>(null)
  const n = points.length
  if (n === 0) return null

  const start = risk ? Date.parse(risk.start) : NaN
  const end = risk ? Date.parse(risk.end) : NaN
  const inRisk = (p: ForecastPoint) => {
    const t = Date.parse(p.target_ts)
    return risk != null && t >= start && t < end
  }
  const riskIdx = points.map((p, i) => (inRisk(p) ? i : -1)).filter((i) => i >= 0)
  const days = points.map((p, i) => ({ i, p })).filter(({ p }) => istHour(p.target_ts) === 0)
  const hovered = hover != null ? points[hover] : null

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const d = e.key === 'ArrowRight' ? 1 : -1
      setHover((h) => Math.min(n - 1, Math.max(0, (h ?? -1) + d)))
    }
  }

  return (
    <div>
      <div
        role="group"
        tabIndex={0}
        aria-label={`Next ${n} hours by AQI category. ${
          risk ? `Risk window ${formatDayTime(risk.start)} to ${formatDayTime(risk.end)}.` : 'No risk window.'
        } Use the arrow keys to read each hour.`}
        onKeyDown={onKeyDown}
        onBlur={() => setHover(null)}
        onMouseLeave={() => setHover(null)}
        className="relative rounded-md pt-9 outline-offset-4"
      >
        {/* Tooltip */}
        {hovered && hover != null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-base px-2.5 py-1 text-xs text-ink shadow-soft"
            style={{ left: `${((hover + 0.5) / n) * 100}%` }}
            aria-live="polite"
          >
            {formatDayTime(hovered.target_ts)} · <span className="font-semibold tabular-nums">{Math.round(hovered.p50)}</span>{' '}
            <span className="text-ink-muted">{hovered.category}</span>
          </div>
        )}

        <div className="flex h-6 items-end gap-px">
          {points.map((p, i) => {
            const risky = inRisk(p)
            return (
              <div
                key={p.target_ts}
                aria-hidden="true"
                onMouseEnter={() => setHover(i)}
                className={`flex-1 rounded-[1px] transition-[height,opacity] ${risky ? 'h-6' : 'h-3.5'} ${
                  hover != null && hover !== i ? 'opacity-70' : ''
                }`}
                style={{ backgroundColor: AQI_COLORS[p.category] }}
              />
            )
          })}
        </div>

        {/* Risk window bracket */}
        {risk && riskIdx.length > 0 && (
          <div
            aria-hidden="true"
            className="absolute mt-1.5 h-1.5 rounded-b border-x border-b border-ink/60"
            style={{ left: `${(riskIdx[0] / n) * 100}%`, width: `${((riskIdx[riskIdx.length - 1] - riskIdx[0] + 1) / n) * 100}%` }}
          />
        )}
      </div>

      {/* Day labels */}
      <div aria-hidden="true" className="relative mt-4 h-4 text-[0.68rem] text-ink-muted">
        {days.map(({ i, p }) => (
          <span key={p.target_ts} className="absolute -translate-x-1/2" style={{ left: `${(i / n) * 100}%` }}>
            {formatWeekday(p.target_ts)}
          </span>
        ))}
      </div>

      {risk && (
        <p className="mt-2 text-xs text-ink-muted">
          <span className="font-medium text-ink">Risk window:</span>{' '}
          {risk.category === 'Severe' ? 'Severe' : 'Very Poor or worse'} · {formatDayTime(risk.start)} – {formatDayTime(risk.end)} ·{' '}
          {formatPercent(risk.probability)}
        </p>
      )}
    </div>
  )
}
