/**
 * AlertCard — one forecast alert: station, category, window, "in X hours" (relative to
 * the issue time in a replay, else now), max probability, peak, a role-based action
 * and "Open forecast". `compact` is the small dashboard version.
 */
import { Link } from 'react-router-dom'
import type { AqiAlert } from '../../types'
import { AQI_COLORS } from '../../utils/aqiColors'
import { formatDayTime, formatPercent, formatWindow } from '../../utils/formatters'
import { getActions, type ActionRole } from '../../utils/recommendations'
import { forecastPathFor, writeSelectedStation } from '../../utils/selectedStation'

const HOUR = 3_600_000

function alertTiming(alert: AqiAlert, reference: number): string {
  const start = Date.parse(alert.start)
  const end = Date.parse(alert.end)
  if (start <= reference && reference < end) return 'Happening now'
  const hours = Math.round((start - reference) / HOUR)
  if (hours < 1) return 'Within the hour'
  if (hours === 1) return 'In 1 hour'
  return `In ${hours} hours`
}

interface AlertCardProps {
  alert: AqiAlert
  reference: number
  role?: ActionRole
  compact?: boolean
}

export default function AlertCard({ alert, reference, role = 'citizen', compact = false }: AlertCardProps) {
  const color = AQI_COLORS[alert.category]
  const label = alert.category === 'Severe' ? 'Severe' : 'Very Poor or worse'
  const timing = alertTiming(alert, reference)
  const action = getActions(alert.category, role)[0]
  const to = forecastPathFor(alert.station.id)
  const open = () => writeSelectedStation(alert.station.id)

  if (compact) {
    return (
      <Link
        to={to}
        onClick={open}
        className="group relative flex items-center gap-3 overflow-hidden rounded-xl border bg-base/50 py-2.5 pr-4 pl-5 text-sm transition-colors hover:bg-base/80"
        style={{ borderColor: `${color}66` }}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-ink">
            {label} at {alert.station.name}
          </span>
          <span className="block truncate text-xs text-ink-muted">
            {timing} · {formatWindow(alert.start, alert.end)} · {formatPercent(alert.max_probability)}
          </span>
        </span>
        <span aria-hidden="true" className="text-ink-muted transition-transform group-hover:translate-x-0.5">
          →
        </span>
      </Link>
    )
  }

  return (
    <article className="relative overflow-hidden rounded-2xl border bg-base/50 p-5 pl-6 shadow-soft" style={{ borderColor: `${color}66` }}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: color }} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[0.68rem] font-medium tracking-[0.24em] text-ink uppercase">
            <span aria-hidden="true" className="h-2 w-2 rounded-full ring-1 ring-ink/20" style={{ backgroundColor: color }} />
            {label}
          </p>
          <h2 className="mt-1 font-display text-[1.6rem] leading-tight font-medium text-ink">{alert.station.name}</h2>
          <p className="mt-1 text-sm text-ink-muted">
            <span className="font-medium text-ink">{timing}</span> · {formatWindow(alert.start, alert.end)} IST
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl leading-none text-ink tabular-nums">{formatPercent(alert.max_probability)}</p>
          <p className="mt-1 text-xs text-ink-muted">max probability</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-ink-muted">
        Peak forecast AQI <span className="font-medium text-ink tabular-nums">{Math.round(alert.peak_p50)}</span> around{' '}
        {formatDayTime(alert.peak_time)}.
      </p>
      {action && (
        <div className="mt-4 rounded-xl border border-line/60 bg-canvas/30 px-4 py-3">
          <p className="text-sm font-medium text-ink">{action.title}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{action.detail}</p>
        </div>
      )}
      <Link
        to={to}
        onClick={open}
        className="mt-4 inline-block text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
      >
        Open forecast →
      </Link>
    </article>
  )
}
