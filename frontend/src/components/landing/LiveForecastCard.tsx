/**
 * Hero "Live forecast" glass card. Rotates through featured stations every 6s with a
 * true crossfade (all panels share one grid cell, so there is no layout shift).
 * Rotation pauses on hover/focus, when off-screen, and never runs under reduced motion;
 * the station dots let anyone switch by hand.
 */
import { useEffect, useState } from 'react'
import type { FeaturedStation } from '../../api/public'
import { AQI_COLORS, getAqiColor } from '../../utils/aqiColors'
import { bandPath, formatMonthYear, linePath, useReducedMotion, type ChartBox } from './shared'

const ROTATE_MS = 6000
const RING_R = 46
const RING_C = 2 * Math.PI * RING_R

function AqiRing({ aqi, color }: { aqi: number | null; color: string }) {
  const frac = aqi == null ? 0 : Math.min(1, aqi / 500)
  return (
    <div className="relative h-[116px] w-[116px] shrink-0">
      <svg viewBox="0 0 108 108" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="54" cy="54" r={RING_R} fill="none" stroke="currentColor" strokeWidth="1" className="text-line" />
        <circle
          cx="54"
          cy="54"
          r={RING_R}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={`${RING_C * frac} ${RING_C}`}
          className="lp-ring-arc"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[2.6rem] leading-none font-medium text-ink tabular-nums">{aqi ?? '—'}</span>
        <span className="mt-1 text-[0.6rem] tracking-[0.22em] text-ink-muted uppercase">AQI</span>
      </div>
    </div>
  )
}

function Sparkline({ s }: { s: FeaturedStation }) {
  const max = Math.max(200, ...s.p90) * 1.06
  const box: ChartBox = { w: 280, h: 64, max, pad: 2 }
  return (
    <figure className="mt-5">
      <svg viewBox={`0 0 ${box.w} ${box.h}`} preserveAspectRatio="none" className="h-16 w-full" role="img" aria-label={`72-hour forecast for ${s.name}, peaking near ${Math.max(...s.sparkline_p50)}`}>
        <path d={bandPath(s.p10, s.p90, box)} fill="var(--v-gold)" opacity="0.16" />
        <path d={linePath(s.sparkline_p50, box)} fill="none" stroke="var(--v-gold)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <figcaption className="mt-1.5 flex justify-between text-[0.62rem] tracking-wider text-ink-muted tabular-nums" aria-hidden="true">
        <span>Now</span>
        <span>+24h</span>
        <span>+48h</span>
        <span>+72h</span>
      </figcaption>
    </figure>
  )
}

function Panel({ s }: { s: FeaturedStation }) {
  const ringColor = s.category ? AQI_COLORS[s.category] : s.aqi != null ? getAqiColor(s.aqi) : 'var(--v-border)'
  const riskColor = s.risk_category ? AQI_COLORS[s.risk_category] : AQI_COLORS.Satisfactory
  return (
    <>
      <div className="mt-4 flex items-center gap-5">
        <AqiRing aqi={s.aqi} color={ringColor} />
        <div className="min-w-0">
          <p className="truncate font-display text-[1.7rem] leading-tight font-medium text-ink">{s.name}</p>
          <p className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
            <span className="h-2 w-2 rounded-full ring-1 ring-ink/20" style={{ backgroundColor: ringColor }} aria-hidden="true" />
            {s.category ?? 'No reading'}
          </p>
        </div>
      </div>
      <Sparkline s={s} />
      <p className="mt-4 flex items-start gap-2.5 border-t border-line/70 pt-4 text-[0.82rem] leading-snug text-ink">
        <span className="mt-1 h-2 w-2 shrink-0 rounded-full ring-1 ring-ink/20" style={{ backgroundColor: riskColor }} aria-hidden="true" />
        {s.risk_text}
      </p>
    </>
  )
}

export default function LiveForecastCard({
  featured,
  mode,
  issuedAt,
  sample,
  onStationChange,
  active: onScreen,
}: {
  featured: FeaturedStation[] | null
  mode: 'live' | 'replay' | 'sample'
  issuedAt: string | null
  sample: boolean
  onStationChange?: (s: FeaturedStation) => void
  /** False while the hero is off-screen: rotation pauses. */
  active: boolean
}) {
  const reduced = useReducedMotion()
  const [idx, setIdx] = useState(0)
  const [hold, setHold] = useState(false)
  const list = featured ?? []
  const count = list.length
  const current = count ? list[idx % count] : null

  useEffect(() => {
    if (reduced || hold || !onScreen || count < 2) return
    const t = window.setInterval(() => setIdx((i) => (i + 1) % count), ROTATE_MS)
    return () => window.clearInterval(t)
  }, [reduced, hold, onScreen, count])

  useEffect(() => {
    if (current) onStationChange?.(current)
  }, [current, onStationChange])

  const tag = sample
    ? 'Sample data'
    : mode === 'replay' && issuedAt
      ? `Replay · ${formatMonthYear(issuedAt)}`
      : 'Live'

  return (
    <aside
      aria-label="Live forecast"
      className="glass relative w-full rounded-[28px] border border-line/80 p-6 shadow-soft sm:p-7"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <div className="flex items-center justify-between">
        <p className="eyebrow">72-hour forecast</p>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line/80 px-2.5 py-1 text-[0.62rem] tracking-[0.14em] text-ink-muted uppercase">
          {tag === 'Live' && <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />}
          {tag}
        </span>
      </div>

      {current === null ? (
        <div className="mt-4 min-h-[300px] animate-pulse rounded-2xl bg-surface/30" aria-label="Loading forecast" />
      ) : (
        <div className="grid min-h-[300px]">
          {list.map((s, i) => {
            const on = i === idx % count
            return (
              <div
                key={s.name}
                aria-hidden={!on}
                inert={!on}
                className={`[grid-area:1/1] transition-opacity duration-700 ease-out ${on ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
              >
                <Panel s={s} />
              </div>
            )
          })}
        </div>
      )}

      {count > 1 && (
        <div className="mt-5 flex items-center gap-1.5" role="group" aria-label="Choose station">
          {list.map((s, i) => {
            const on = i === idx % count
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => setIdx(i)}
                aria-label={`Show ${s.name}`}
                aria-pressed={on}
                className="group flex h-6 items-center"
              >
                <span className={`block h-[3px] rounded-full transition-all duration-500 ${on ? 'w-6 bg-accent-soft' : 'w-3 bg-line group-hover:bg-ink-muted'}`} />
              </button>
            )
          })}
        </div>
      )}
    </aside>
  )
}
