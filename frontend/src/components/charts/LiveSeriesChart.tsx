/**
 * LiveSeriesChart — for each hour of the last 7 days: the forecast issued `lead` hours
 * earlier (gold P50 line + P10–P90 band) vs what actually happened (ink line).
 * Hours not yet verified show the forecast only. Same look as ForecastChart.
 */
import { useMemo } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { LiveSeriesPoint } from '../../api/model'
import { AQI_COLORS, type AqiCategory } from '../../utils/aqiColors'
import { formatDayTime, formatWeekday, istHour } from '../../utils/formatters'

const AXIS_TICK = { fill: 'var(--v-text-2)', fontSize: 11 }
const THRESHOLDS: { y: number; category: AqiCategory }[] = [
  { y: 200, category: 'Poor' },
  { y: 300, category: 'Very Poor' },
  { y: 400, category: 'Severe' },
]

interface Row {
  t: number
  p50: number
  band: [number, number]
  actual: number | null
  issued: string
}

interface TipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: Row }>
  lead: number
}

function Tip({ active, payload, lead }: TipProps) {
  const r = payload?.[0]?.payload
  if (!active || !r) return null
  return (
    <div className="glass rounded-xl border border-line px-3 py-2 text-xs shadow-soft">
      <p className="font-medium text-ink">{formatDayTime(r.t)} IST</p>
      <p className="mt-1 text-ink-muted">
        Forecast ({lead} h ahead): <span className="text-ink tabular-nums">{Math.round(r.p50)}</span>{' '}
        <span className="tabular-nums">({Math.round(r.band[0])}–{Math.round(r.band[1])})</span>
      </p>
      <p className="text-ink-muted">
        Actual: <span className="text-ink tabular-nums">{r.actual ?? 'not yet'}</span>
      </p>
    </div>
  )
}

export default function LiveSeriesChart({ points, lead }: { points: LiveSeriesPoint[]; lead: number }) {
  const rows = useMemo<Row[]>(
    () =>
      points.map((p) => ({
        t: Date.parse(p.target_ts),
        p50: p.p50,
        band: [p.p10, p.p90],
        actual: p.actual,
        issued: p.issued_at,
      })),
    [points],
  )
  if (rows.length === 0) return null
  const start = rows[0].t
  const end = rows[rows.length - 1].t
  const ticks = rows.filter((r) => istHour(r.t) === 0).map((r) => r.t)
  const yMax = Math.min(500, Math.max(300, ...rows.map((r) => Math.max(r.band[1], r.actual ?? 0))) + 30)
  const yTicks = [0, 100, 200, 300, 400, 500].filter((v) => v <= yMax)

  return (
    <div className="h-[280px] w-full sm:h-[320px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 12, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--v-border)" strokeOpacity={0.45} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[start, end]}
            ticks={ticks}
            tickFormatter={(t: number) => formatWeekday(t)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: 'var(--v-border)' }}
            tickMargin={8}
          />
          <YAxis domain={[0, yMax]} ticks={yTicks} tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} allowDataOverflow />
          {THRESHOLDS.filter((th) => th.y <= yMax).map(({ y, category }) => (
            <ReferenceLine key={y} y={y} stroke={AQI_COLORS[category]} strokeOpacity={0.5} strokeDasharray="4 5" />
          ))}
          <Area dataKey="band" type="monotone" stroke="none" fill="var(--v-gold)" fillOpacity={0.18} activeDot={false} isAnimationActive={false} />
          <Line
            dataKey="p50"
            type="monotone"
            stroke="var(--v-gold)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3.5, fill: 'var(--v-gold)', stroke: 'var(--v-bg-main)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="actual"
            type="monotone"
            stroke="var(--v-text)"
            strokeWidth={1.4}
            dot={false}
            connectNulls={false}
            activeDot={{ r: 3, fill: 'var(--v-text)', stroke: 'none' }}
            isAnimationActive={false}
          />
          <Tooltip content={<Tip lead={lead} />} cursor={{ stroke: 'var(--v-border)' }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
