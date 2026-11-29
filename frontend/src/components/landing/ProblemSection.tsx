/**
 * "One number lies" — a single grey city average splits into five real station values
 * from the same hour (the widest spread in the past week, from /public/landing).
 * Values count from the city number to each station's; colours resolve to the AQI band.
 */
import { useRef } from 'react'
import type { LandingData, LandingStation } from '../../api/public'
import { AQI_COLORS, getAqiCategory } from '../../utils/aqiColors'
import { formatDateTime } from '../../utils/formatters'
import { CONTAINER, CountUp, Eyebrow, FadeUp, useCountUp, useInView } from './shared'

function StationPill({ s, from, go, i }: { s: LandingStation; from: number; go: boolean; i: number }) {
  const value = useCountUp(s.aqi, go, { from, duration: 1500 + i * 120 })
  const color = AQI_COLORS[s.category]
  return (
    <li
      className={`lp-split flex items-center justify-between gap-4 rounded-full border border-line/80 bg-base/50 py-2.5 pr-5 pl-3 ${go ? 'is-in' : ''}`}
      style={{ transitionDelay: go ? `${180 + i * 110}ms` : undefined }}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className="h-3 w-3 shrink-0 rounded-full ring-1 ring-ink/20 transition-colors duration-[1200ms]"
          style={{ backgroundColor: go ? color : 'var(--v-surface)' }}
          aria-hidden="true"
        />
        <span className="truncate text-sm text-ink">{s.name}</span>
      </span>
      <span className="flex items-baseline gap-2">
        <span className="font-display text-[1.6rem] leading-none font-medium text-ink tabular-nums">{Math.round(value)}</span>
        <span className="hidden w-[5.5rem] text-right text-[0.7rem] text-ink-muted sm:inline">{go ? s.category : getAqiCategory(from)}</span>
      </span>
    </li>
  )
}

export default function ProblemSection({ data }: { data: LandingData | null }) {
  const vizRef = useRef<HTMLDivElement>(null)
  const statsRef = useRef<HTMLDivElement>(null)
  const vizIn = useInView(vizRef, { threshold: 0.35 })
  const statsIn = useInView(statsRef, { threshold: 0.3 })
  const spread = data?.spread ?? null
  const go = vizIn && spread !== null
  const skill = data?.metrics?.skill_pct ?? null

  return (
    <section aria-labelledby="problem-title" className="py-28 sm:py-36">
      <div className={CONTAINER}>
        <FadeUp className="mx-auto max-w-4xl text-center">
          <Eyebrow>The problem</Eyebrow>
          <h2 id="problem-title" className="mt-5 font-display text-[2.5rem] leading-[1.04] font-medium tracking-[-0.01em] text-ink sm:text-[3.8rem] lg:text-[4.4rem]">
            <span className="block">Delhi gets one number.</span>
            <span className="block italic text-accent-soft">Your street breathes another.</span>
          </h2>
        </FadeUp>

        <div ref={vizRef} className="mx-auto mt-16 grid max-w-4xl items-center gap-8 md:grid-cols-[auto_1fr_minmax(0,1.3fr)] md:gap-6">
          {/* The single number */}
          <div className="flex flex-col items-center gap-3 md:items-start">
            <div className="inline-flex items-center gap-3 rounded-full border border-line bg-surface/40 py-3 pr-6 pl-4">
              <span className="h-3 w-3 rounded-full bg-ink-muted/60" aria-hidden="true" />
              <span className="text-sm text-ink-muted">Delhi AQI</span>
              <span className="font-display text-[2rem] leading-none font-medium text-ink tabular-nums">{spread?.city_aqi ?? '—'}</span>
            </div>
            <p className="text-[0.7rem] tracking-wide text-ink-muted">
              {spread ? `City average · ${formatDateTime(spread.ts)} IST` : 'City average'}
            </p>
          </div>

          {/* Connector: one line fanning into five */}
          <svg viewBox="0 0 120 200" className="mx-auto hidden h-[220px] w-[110px] md:block" aria-hidden="true" preserveAspectRatio="none">
            {[20, 60, 100, 140, 180].map((y, i) => (
              <path
                key={y}
                d={`M0 100 C 60 100, 60 ${y}, 120 ${y}`}
                fill="none"
                stroke="var(--v-border)"
                strokeWidth="1"
                pathLength={1}
                className={`lp-draw ${go ? 'is-in' : ''}`}
                style={{ transitionDelay: go ? `${i * 90}ms` : undefined }}
              />
            ))}
          </svg>
          <span className="text-center text-lg text-ink-muted md:hidden" aria-hidden="true">↓</span>

          {/* The same hour, station by station */}
          <ol className="flex flex-col gap-2.5" aria-label="Station readings in the same hour">
            {(spread?.stations ?? []).map((s, i) => (
              <StationPill key={s.name} s={s} from={spread!.city_aqi} go={go} i={i} />
            ))}
          </ol>
        </div>
        {spread && (
          <p className="mx-auto mt-6 max-w-4xl text-center text-xs text-ink-muted md:text-right">
            Same hour, same city: a gap of {spread.stations[spread.stations.length - 1].aqi - spread.stations[0].aqi} AQI points between stations.
          </p>
        )}

        <div ref={statsRef} className="mt-24 grid gap-4 md:grid-cols-3">
          {[
            { node: <><span className="text-ink-muted">~</span><CountUp to={40} start={statsIn} /></>, label: 'monitoring stations', body: 'stand in for 250 municipal wards, each with its own traffic, dust and burning.' },
            { node: <CountUp to={72} start={statsIn} suffix="h" />, label: 'of advance warning', body: 'enough to change a school day, a hospital shift or a commute, not just read about it.' },
            {
              node: skill != null ? <CountUp to={skill} start={statsIn} suffix="%" /> : '—',
              label: 'more accurate',
              body: 'than assuming tomorrow will be like today, on a winter the model never saw.',
            },
          ].map((s, i) => (
            <FadeUp key={s.label} delay={i * 110}>
              <div className="h-full rounded-3xl border border-line/70 bg-base/35 p-7">
                <p className="font-display text-[3.6rem] leading-none font-medium text-ink">{s.node}</p>
                <p className="mt-3 eyebrow">{s.label}</p>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">{s.body}</p>
              </div>
            </FadeUp>
          ))}
        </div>
      </div>
    </section>
  )
}
