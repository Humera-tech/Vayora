/** AqiDial — 270° ring filled to AQI / 500 in the CPCB category colour, value in the centre. */
import { getAqiBand } from '../../utils/aqiColors'

const SIZE = 220
const STROKE = 14
const R = (SIZE - STROKE) / 2
const C = 2 * Math.PI * R
const ARC = 0.75 * C // 270°

export default function AqiDial({ aqi }: { aqi: number | null }) {
  const band = aqi != null ? getAqiBand(aqi) : null
  const frac = aqi != null ? Math.min(1, Math.max(0, aqi / 500)) : 0
  const label = aqi != null && band ? `AQI ${Math.round(aqi)}, ${band.category}` : 'No current reading'

  return (
    <div role="img" aria-label={label} className="relative mx-auto aspect-square w-full max-w-[220px]">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full -rotate-[225deg]" aria-hidden="true">
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          stroke="var(--v-border)"
          strokeOpacity={0.6}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${ARC} ${C}`}
        />
        {band && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={band.color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.001, ARC * frac)} ${C}`}
            style={{ transition: 'stroke-dasharray 700ms cubic-bezier(0.2, 0.7, 0.2, 1)' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[0.62rem] font-medium tracking-[0.28em] text-ink-muted uppercase">AQI now</span>
        <span className="font-display text-6xl leading-none font-medium text-ink tabular-nums">
          {aqi != null ? Math.round(aqi) : '—'}
        </span>
        <span className="mt-1.5 text-sm text-ink-muted">{band?.category ?? 'No data'}</span>
      </div>
    </div>
  )
}
