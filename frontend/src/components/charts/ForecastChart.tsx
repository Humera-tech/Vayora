/**
 * ForecastChart — 72h AQI forecast (Recharts).
 * Left: last 24h of observed AQI, faded. Right: P50 line in muted gold with the
 * P10–P90 band shaded. A "Now" marker and dashed CPCB thresholds (200/300/400).
 * The forecast starts from the latest observation, so the band opens out from a point.
 * Replay: `actuals` (what really happened after the issue time) is drawn as a thin
 * contrasting "Actual" line over the forecast.
 */
import { useMemo } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ForecastPoint, Reading } from '../../types'
import { AQI_COLORS, getAqiCategory, type AqiCategory } from '../../utils/aqiColors'
import { formatDayTime, formatPercent, formatTime, formatWeekday, istHour } from '../../utils/formatters'
import AqiBadge from '../common/AqiBadge'

const HOUR = 3_600_000
const IST_OFFSET = 5.5 * HOUR

export type RangeHours = 24 | 48 | 72

interface Row {
  t: number
  /** Observed before the issue time (faded). */
  actual?: number
  /** Observed after the issue time (replay "Actual" line). */
  observed?: number
  p50?: number
  band?: [number, number]
  point?: ForecastPoint
}

interface ForecastChartProps {
  points: ForecastPoint[]
  history: Reading[]
  issuedAt: string
  rangeHours: RangeHours
  now: number
  historyHours?: number
  /** Readings after the issue time (replay). */
  actuals?: Reading[]
  /** Label on the vertical marker at `now`. */
  nowLabel?: string
}

const THRESHOLDS: { y: number; category: AqiCategory }[] = [
  { y: 200, category: 'Poor' },
  { y: 300, category: 'Very Poor' },
  { y: 400, category: 'Severe' },
]

const AXIS_TICK = { fill: 'var(--v-text-2)', fontSize: 11 }

function buildRows(points: ForecastPoint[], history: Reading[], actuals: Reading[], start: number, end: number): Row[] {
  const rows: Row[] = history.map((r) => ({ t: Date.parse(r.ts), actual: r.aqi }))
  // Bridge: start the forecast line and band at the latest observation.
  const last = rows[rows.length - 1]
  const first = points[0]
  if (last && first && Date.parse(first.target_ts) - last.t <= 2 * HOUR && last.actual != null) {
    last.p50 = last.actual
    last.band = [last.actual, last.actual]
  }
  for (const p of points) {
    rows.push({ t: Date.parse(p.target_ts), p50: p.p50, band: [p.p10, p.p90], point: p })
  }
  if (actuals.length) {
    // The Actual line also starts from the last observation before the issue time.
    if (last?.actual != null) last.observed = last.actual
    const byTime = new Map(rows.map((r) => [r.t, r]))
    for (const a of actuals) {
      const t = Date.parse(a.ts)
      const row = byTime.get(t)
      if (row) row.observed = a.aqi
      else rows.push({ t, observed: a.aqi })
    }
    rows.sort((a, b) => a.t - b.t)
  }
  return rows.filter((r) => r.t >= start && r.t <= end)
}

/** Ticks on IST hour boundaries every `stepHours`. */
function buildTicks(start: number, end: number, stepHours: number): number[] {
  const step = stepHours * HOUR
  const ticks: number[] = []
  for (let t = Math.ceil((start + IST_OFFSET) / step) * step - IST_OFFSET; t <= end; t += step) ticks.push(t)
  return ticks
}

function formatTick(t: number): string {
  return istHour(t) === 0 ? formatWeekday(t) : formatTime(t)
}

function ThresholdLabel({ viewBox, text }: { viewBox?: { x?: number; y?: number; width?: number }; text: string }) {
  if (!viewBox || viewBox.x == null || viewBox.y == null || viewBox.width == null) return null
  return (
    <text x={viewBox.x + viewBox.width - 4} y={viewBox.y - 5} textAnchor="end" fontSize={10} fill="var(--v-text-2)" opacity={0.75}>
      {text}
    </text>
  )
}

function NowLabel({ viewBox, text }: { viewBox?: { x?: number; y?: number }; text: string }) {
  if (!viewBox || viewBox.x == null || viewBox.y == null) return null
  return (
    <text x={viewBox.x + 5} y={viewBox.y + 12} fontSize={10} letterSpacing="0.12em" fill="var(--v-text)" opacity={0.7}>
      {text.toUpperCase()}
    </text>
  )
}

function EndLabel({ viewBox, text }: { viewBox?: { x?: number; y?: number }; text: string }) {
  if (!viewBox || viewBox.x == null || viewBox.y == null) return null
  return (
    <text x={viewBox.x - 6} y={viewBox.y - 8} textAnchor="end" fontSize={10} fontWeight={600} fill="var(--v-text)">
      {text}
    </text>
  )
}

interface TooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: Row }>
}

function ChartTooltip({ active, payload }: TooltipProps) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const p = row.point
  return (
    <div className="glass min-w-44 rounded-xl border border-line px-3.5 py-3 text-xs shadow-soft">
      <p className="font-medium text-ink">{formatDayTime(row.t)} <span className="text-ink-muted">IST</span></p>
      {p ? (
        <>
          <div className="mt-2 flex items-center justify-between gap-4">
            <span className="text-ink-muted">Forecast (P50)</span>
            <span className="font-semibold text-ink tabular-nums">{Math.round(p.p50)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-ink-muted">Likely range</span>
            <span className="text-ink tabular-nums">
              {Math.round(p.p10)}–{Math.round(p.p90)}
            </span>
          </div>
          {(p.prob_very_poor >= 0.05 || p.prob_severe >= 0.05) && (
            <div className="mt-1 flex items-center justify-between gap-4">
              <span className="text-ink-muted">{p.prob_severe >= 0.05 ? 'Chance of Severe' : 'Very Poor or worse'}</span>
              <span className="text-ink tabular-nums">
                {formatPercent(p.prob_severe >= 0.05 ? p.prob_severe : p.prob_very_poor)}
              </span>
            </div>
          )}
          {row.observed != null && (
            <div className="mt-1 flex items-center justify-between gap-4">
              <span className="text-ink-muted">Actual</span>
              <span className="font-semibold text-ink tabular-nums">{row.observed}</span>
            </div>
          )}
          <AqiBadge category={p.category} size="sm" className="mt-2.5" />
        </>
      ) : row.actual == null && row.observed != null ? (
        <>
          <div className="mt-2 flex items-center justify-between gap-4">
            <span className="text-ink-muted">Actual</span>
            <span className="font-semibold text-ink tabular-nums">{row.observed}</span>
          </div>
          <AqiBadge category={getAqiCategory(row.observed)} size="sm" className="mt-2.5" />
        </>
      ) : (
        row.actual != null && (
          <>
            <div className="mt-2 flex items-center justify-between gap-4">
              <span className="text-ink-muted">Observed</span>
              <span className="font-semibold text-ink tabular-nums">{row.actual}</span>
            </div>
            <AqiBadge category={getAqiCategory(row.actual)} size="sm" className="mt-2.5" />
          </>
        )
      )}
    </div>
  )
}

const NO_ACTUALS: Reading[] = []

export default function ForecastChart({
  points,
  history,
  issuedAt,
  rangeHours,
  now,
  historyHours = 24,
  actuals = NO_ACTUALS,
  nowLabel = 'Now',
}: ForecastChartProps) {
  const anchor = Date.parse(issuedAt)
  const start = anchor - historyHours * HOUR
  const end = anchor + rangeHours * HOUR

  const rows = useMemo(() => buildRows(points, history, actuals, start, end), [points, history, actuals, start, end])
  const ticks = useMemo(() => buildTicks(start, end, rangeHours === 24 ? 6 : 12), [start, end, rangeHours])

  const maxValue = rows.reduce((m, r) => Math.max(m, r.band?.[1] ?? 0, r.actual ?? 0, r.observed ?? 0), 0)
  const lastObserved = rows.findLast((r) => r.observed != null && r.t > anchor)
  const yMax = Math.min(500, Math.max(250, Math.ceil((maxValue + 30) / 50) * 50))
  const yTicks = [0, 100, 200, 300, 400, 500].filter((v) => v <= yMax)
  const showNow = now >= start && now <= end

  return (
    <div className="h-[300px] w-full sm:h-[360px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 16, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--v-border)" strokeOpacity={0.45} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[start, end]}
            ticks={ticks}
            tickFormatter={formatTick}
            allowDataOverflow
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: 'var(--v-border)' }}
            tickMargin={8}
          />
          <YAxis domain={[0, yMax]} ticks={yTicks} tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} allowDataOverflow />

          {THRESHOLDS.map(({ y, category }) => (
            <ReferenceLine
              key={y}
              y={y}
              stroke={AQI_COLORS[category]}
              strokeOpacity={0.55}
              strokeDasharray="4 5"
              label={<ThresholdLabel text={category} />}
            />
          ))}

          <Area
            dataKey="band"
            type="monotone"
            stroke="none"
            fill="var(--v-gold)"
            fillOpacity={0.18}
            activeDot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="actual"
            type="monotone"
            stroke="var(--v-text-2)"
            strokeOpacity={0.55}
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 3, fill: 'var(--v-text-2)', stroke: 'none' }}
            isAnimationActive={false}
          />
          <Line
            dataKey="p50"
            type="monotone"
            stroke="var(--v-gold)"
            strokeWidth={2.25}
            dot={false}
            activeDot={{ r: 4, fill: 'var(--v-gold)', stroke: 'var(--v-bg-main)', strokeWidth: 2 }}
            isAnimationActive={false}
          />

          {actuals.length > 0 && (
            <Line
              dataKey="observed"
              type="monotone"
              stroke="var(--v-text)"
              strokeOpacity={0.9}
              strokeWidth={1.25}
              dot={false}
              activeDot={{ r: 3, fill: 'var(--v-text)', stroke: 'none' }}
              isAnimationActive={false}
            />
          )}
          {lastObserved?.observed != null && (
            <ReferenceDot x={lastObserved.t} y={lastObserved.observed} r={0} label={<EndLabel text="Actual" />} />
          )}

          {showNow && (
            <ReferenceLine
              x={now}
              stroke="var(--v-text)"
              strokeOpacity={0.45}
              strokeDasharray="2 4"
              label={<NowLabel text={nowLabel} />}
            />
          )}

          <Tooltip
            content={<ChartTooltip />}
            cursor={{ stroke: 'var(--v-border)', strokeWidth: 1 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
