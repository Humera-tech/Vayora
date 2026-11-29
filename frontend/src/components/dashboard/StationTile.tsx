/**
 * StationTile — compact station card: name, AQI, category dot and a 48 h sparkline
 * (last 24 h observed, solid; next 24 h forecast P50, dashed gold).
 */
import type { StationOverview } from '../../types'
import { AQI_COLORS } from '../../utils/aqiColors'
import { isInactive } from '../../utils/dataStatus'

const W = 132
const H = 34
const HOUR = 3_600_000

function Sparkline({ o }: { o: StationOverview }) {
  const anchor = o.issued_at ? Date.parse(o.issued_at) : o.history.length ? Date.parse(o.history[o.history.length - 1].ts) : null
  if (anchor == null || (o.history.length === 0 && o.forecast.length === 0)) return null
  const t0 = anchor - 24 * HOUR
  const values = [...o.history, ...o.forecast].map((p) => p.aqi)
  const max = Math.max(300, ...values)
  const x = (ts: string) => ((Date.parse(ts) - t0) / (48 * HOUR)) * W
  const y = (v: number) => H - 2 - (Math.min(v, 500) / max) * (H - 4)
  const line = (pts: { ts: string; aqi: number }[]) => pts.map((p) => `${x(p.ts).toFixed(1)},${y(p.aqi).toFixed(1)}`).join(' ')
  const last = o.history[o.history.length - 1]
  // Join the forecast to the last observation so the two halves meet.
  const future = last ? [last, ...o.forecast] : o.forecast

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="h-9">
      <line x1={W / 2} x2={W / 2} y1={0} y2={H} stroke="var(--v-border)" strokeDasharray="2 3" />
      {o.history.length > 1 && (
        <polyline points={line(o.history)} fill="none" stroke="var(--v-text-2)" strokeOpacity={0.75} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
      )}
      {future.length > 1 && (
        <polyline
          points={line(future)}
          fill="none"
          stroke="var(--v-gold)"
          strokeWidth={1.6}
          strokeDasharray="3 2.5"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}

export default function StationTile({ o, selected, onOpen }: { o: StationOverview; selected: boolean; onOpen: () => void }) {
  const { station } = o
  const inactive = isInactive(station)
  const aqi = inactive ? null : station.latest_aqi
  const color = !inactive && station.category ? AQI_COLORS[station.category] : null
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${station.name}: ${aqi != null ? `AQI ${aqi}, ${station.category}` : 'no recent data'}. Open forecast.`}
      className={[
        'group flex cursor-pointer flex-col rounded-2xl border bg-base/50 p-4 text-left shadow-soft transition-colors',
        selected ? 'border-accent-soft' : 'border-line/70 hover:border-accent',
      ].join(' ')}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-ink">{station.name}</span>
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: color ?? 'var(--v-border)' }} />
      </span>
      {aqi != null ? (
        <span className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-3xl leading-none text-ink tabular-nums">{aqi}</span>
          <span className="truncate text-xs text-ink-muted">{station.category}</span>
        </span>
      ) : (
        <span className="mt-2 text-xs text-ink-muted">No recent data</span>
      )}
      <span className="mt-2 block">
        <Sparkline o={o} />
      </span>
    </button>
  )
}
