/**
 * "How Vayora sees it coming" — scrollytelling. On large screens a sticky left column
 * shows the active step's number and title, with a thin progress rail; the right column
 * scrolls through four visuals that play as each step arrives. On small screens it is
 * a simple stacked list. Reduced motion: every visual is shown in its final state.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FeaturedStation } from '../../api/public'
import { getAqiColor } from '../../utils/aqiColors'
import NavIcon, { type NavIconName } from '../layout/NavIcon'
import { bandPath, CONTAINER, linePath, SectionHead, useInView, useOnScreen, yOf, type ChartBox } from './shared'

const STEPS = [
  { title: 'Collect', body: 'CPCB station readings and Open-Meteo weather, every hour.' },
  { title: 'Forecast', body: 'LightGBM predicts every hour for the next 72, with a range, not a guess.' },
  { title: 'Warn', body: 'Alerts fire on probability: “72% chance of Severe on Thursday.”' },
  { title: 'Act', body: 'Every alert becomes an action for schools, hospitals, commuters and you.' },
] as const

// --- 01 Collect: stations on a stylised Delhi outline ---------------------------------

const LON0 = 76.83
const LON1 = 77.36
const LAT0 = 28.39
const LAT1 = 28.89
const MAP_W = 300
const MAP_H = 280
const px = (lon: number, lat: number) =>
  `${(((lon - LON0) / (LON1 - LON0)) * MAP_W).toFixed(1)},${(((LAT1 - lat) / (LAT1 - LAT0)) * MAP_H).toFixed(1)}`

const OUTLINE: [number, number][] = [
  [77.1, 28.88], [77.2, 28.86], [77.25, 28.8], [77.33, 28.72], [77.35, 28.62], [77.33, 28.55], [77.28, 28.5],
  [77.24, 28.42], [77.15, 28.41], [77.1, 28.47], [77.02, 28.5], [76.94, 28.52], [76.84, 28.57], [76.86, 28.64],
  [76.94, 28.7], [76.98, 28.77], [77.05, 28.84],
]
const RIVER: [number, number][] = [[77.21, 28.88], [77.23, 28.76], [77.25, 28.66], [77.28, 28.56], [77.31, 28.47]]
const STATIONS: [number, number][] = [
  [77.3164, 28.6469], [77.241, 28.6286], [77.131, 28.674], [77.1869, 28.5633], [77.0719, 28.571],
  [77.1199, 28.7325], [77.2273, 28.5918], [77.2011, 28.6364], [77.1706, 28.7328], [77.2713, 28.5308],
]

function CollectVisual() {
  return (
    <div className="flex h-full flex-col">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="mx-auto h-full max-h-[260px] w-auto flex-1" role="img" aria-label="Monitoring stations across a map of Delhi">
        <polygon points={OUTLINE.map(([lo, la]) => px(lo, la)).join(' ')} fill="var(--v-bg-primary)" fillOpacity="0.5" stroke="var(--v-border)" strokeWidth="1" strokeLinejoin="round" />
        <polyline points={RIVER.map(([lo, la]) => px(lo, la)).join(' ')} fill="none" stroke="var(--v-accent)" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="3 4" />
        {STATIONS.map(([lo, la], i) => {
          const [x, y] = px(lo, la).split(',').map(Number)
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="5" fill="none" stroke="var(--v-gold)" strokeWidth="1" className="lp-ping" style={{ animationDelay: `${(i * 0.37) % 2.4}s` }} />
              <circle cx={x} cy={y} r="2.6" fill="var(--v-gold)" />
            </g>
          )
        })}
      </svg>
      <div className="mt-4 flex flex-wrap justify-center gap-2 text-[0.7rem] text-ink-muted">
        <span className="rounded-full border border-line/80 px-3 py-1">CPCB · hourly AQI</span>
        <span className="rounded-full border border-line/80 px-3 py-1">Open-Meteo · wind, humidity, mixing height</span>
      </div>
    </div>
  )
}

// --- 02 Forecast: line + band drawing itself ------------------------------------------

function ForecastVisual({ s, play }: { s: FeaturedStation; play: boolean }) {
  const box: ChartBox = { w: 520, h: 220, max: 500, pad: 6 }
  return (
    <figure className="flex h-full flex-col">
      <svg viewBox={`0 0 ${box.w} ${box.h}`} preserveAspectRatio="none" className="h-full min-h-[200px] w-full flex-1" role="img" aria-label={`72-hour forecast band for ${s.name}`}>
        {[100, 200, 300, 400].map((v) => (
          <line key={v} x1="0" x2={box.w} y1={yOf(v, box)} y2={yOf(v, box)} stroke="var(--v-border)" strokeOpacity="0.6" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={bandPath(s.p10, s.p90, box)} fill="var(--v-gold)" className={`lp-band ${play ? 'is-in' : ''}`} />
        <path
          d={linePath(s.sparkline_p50, box)}
          fill="none"
          stroke="var(--v-gold)"
          strokeWidth="2"
          strokeLinejoin="round"
          pathLength={1}
          className={`lp-draw lp-draw-slow ${play ? 'is-in' : ''}`}
        />
      </svg>
      <figcaption className="mt-3 flex items-center justify-between text-[0.7rem] text-ink-muted">
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-gold" aria-hidden="true" />P50 forecast</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-gold/20" aria-hidden="true" />P10–P90 range</span>
        </span>
        <span>{s.name}</span>
      </figcaption>
    </figure>
  )
}

// --- 03 Warn: 72-segment risk strip ---------------------------------------------------

function WarnVisual({ s, play }: { s: FeaturedStation; play: boolean }) {
  const n = s.sparkline_p50.length || 72
  const hasRisk = s.risk_start_h != null && s.risk_end_h != null
  const prob = s.risk_probability != null ? Math.round(s.risk_probability * 100) : null
  return (
    <div className="flex h-full flex-col justify-center">
      <div className="flex items-baseline justify-between gap-4">
        <p className="font-display text-[3.4rem] leading-none font-medium text-ink tabular-nums">{prob != null ? `${prob}%` : '0%'}</p>
        <p className="text-right text-xs text-ink-muted">{hasRisk ? `chance of ${s.risk_category === 'Severe' ? 'Severe' : 'Very Poor or worse'}` : 'no severe risk'} · {s.name}</p>
      </div>
      <div className="relative mt-8">
        {hasRisk && (
          <div
            className={`lp-window absolute -top-4 -bottom-4 rounded-md border border-ink/60 ${play ? 'is-in' : ''}`}
            style={{ left: `${(s.risk_start_h! / n) * 100}%`, width: `${Math.max(1.5, ((s.risk_end_h! - s.risk_start_h!) / n) * 100)}%` }}
            aria-hidden="true"
          />
        )}
        <div className="flex h-14 gap-[2px]" role="img" aria-label={`Hourly risk for the next 72 hours: ${s.risk_text}`}>
          {s.sparkline_p50.map((v, i) => (
            <span
              key={i}
              className={`lp-seg flex-1 rounded-[2px] ${play ? 'is-in' : ''}`}
              style={{ backgroundColor: getAqiColor(v), transitionDelay: play ? `${i * 14}ms` : undefined }}
            />
          ))}
        </div>
      </div>
      <div className="mt-6 flex justify-between text-[0.65rem] tracking-wider text-ink-muted tabular-nums" aria-hidden="true">
        <span>Now</span>
        <span>+24h</span>
        <span>+48h</span>
        <span>+72h</span>
      </div>
      <p className="mt-6 inline-flex w-fit items-center gap-2 rounded-full border border-line/80 px-3.5 py-1.5 text-[0.78rem] text-ink">
        <NavIcon name="bell" size={14} className="text-gold" />
        {s.risk_text}
      </p>
    </div>
  )
}

// --- 04 Act: three action cards fanning out -------------------------------------------

const ACTIONS: { icon: NavIconName; who: string; what: string; when: string }[] = [
  { icon: 'school', who: 'School', what: 'Move Friday’s assembly indoors.', when: 'Fri 08:00' },
  { icon: 'hospital', who: 'Hospital', what: 'Add a respiratory shift tonight.', when: 'Thu 20:00' },
  { icon: 'commuter', who: 'Commuter', what: 'Take the metro, leave after 10.', when: 'Fri 09:00' },
]

function ActVisual({ play }: { play: boolean }) {
  return (
    <div className="relative flex h-full min-h-[240px] items-center justify-center">
      {ACTIONS.map((a, i) => (
        <article key={a.who} className={`lp-fan lp-fan-${i} absolute w-[62%] max-w-[250px] rounded-2xl border border-line/80 bg-canvas p-4 shadow-soft ${play ? 'is-in' : ''}`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[0.68rem] tracking-[0.2em] text-ink-muted uppercase">
              <NavIcon name={a.icon} size={15} className="text-gold" />
              {a.who}
            </span>
            <span className="text-[0.65rem] text-ink-muted tabular-nums">{a.when}</span>
          </div>
          <p className="mt-3 font-display text-[1.25rem] leading-snug text-ink">{a.what}</p>
        </article>
      ))}
    </div>
  )
}

// --- Section --------------------------------------------------------------------------

function Step({ index, active, onActive, children }: { index: number; active: boolean; onActive: (i: number) => void; children: (play: boolean) => ReactNode }) {
  const ref = useRef<HTMLLIElement>(null)
  const play = useInView(ref, { threshold: 0.45, rootMargin: '0px' })
  const onScreen = useOnScreen(ref)

  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onActive(index), { rootMargin: '-45% 0px -45% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [index, onActive])

  const step = STEPS[index]
  return (
    <li ref={ref} className={`relative pl-8 lg:flex lg:min-h-[78vh] lg:items-center lg:pl-0 ${onScreen ? '' : 'is-paused'}`}>
      {/* Mobile rail dot */}
      <span className={`absolute top-1.5 left-[-5px] h-2.5 w-2.5 rounded-full border transition-colors duration-500 lg:hidden ${active || play ? 'border-accent-soft bg-accent-soft' : 'border-line bg-canvas'}`} aria-hidden="true" />
      <div className="w-full">
        <div className="lg:sr-only">
          <p className="font-display text-2xl text-accent-soft tabular-nums">{String(index + 1).padStart(2, '0')}</p>
          <h3 className="mt-1 text-lg font-semibold text-ink">{step.title}</h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{step.body}</p>
        </div>
        <div className="mt-6 h-[320px] rounded-3xl border border-line/70 bg-base/35 p-6 sm:h-[360px] sm:p-8 lg:mt-0">{children(play)}</div>
      </div>
    </li>
  )
}

export default function HowItWorks({ featured }: { featured: FeaturedStation | null }) {
  const [active, setActive] = useState(0)

  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-16 border-y border-line/60 bg-base/25 py-28 sm:py-36">
      <div className={CONTAINER}>
        <SectionHead id="how-title" eyebrow="How Vayora sees it coming" title={<>From a sensor reading <span className="italic text-accent-soft">to a safer choice.</span></>} />

        <div className="mt-16 lg:mt-8 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
          {/* Sticky narrator (large screens) — decorative duplicate of each step's text. */}
          <div className="hidden lg:block" aria-hidden="true">
            <div className="sticky top-[24vh] flex gap-8">
              <div className="relative w-px self-stretch bg-line">
                <div className="lp-rail-fill absolute top-0 left-0 w-px bg-accent-soft" style={{ height: `${((active + 1) / STEPS.length) * 100}%` }} />
                {STEPS.map((_, i) => (
                  <span
                    key={i}
                    className={`absolute left-[-4px] h-[9px] w-[9px] rounded-full border transition-colors duration-500 ${i <= active ? 'border-accent-soft bg-accent-soft' : 'border-line bg-canvas'}`}
                    style={{ top: `calc(${(i / (STEPS.length - 1)) * 100}% - 4px)` }}
                  />
                ))}
              </div>
              <div className="grid min-h-[300px] flex-1">
                {STEPS.map((s, i) => (
                  <div key={s.title} className={`[grid-area:1/1] transition-[opacity,transform] duration-600 ease-out ${i === active ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'}`}>
                    <p className="font-display text-[7.5rem] leading-[0.9] font-medium text-accent-soft tabular-nums">{String(i + 1).padStart(2, '0')}</p>
                    <p className="mt-4 font-display text-[2.4rem] leading-tight text-ink">{s.title}</p>
                    <p className="mt-3 max-w-sm text-[0.98rem] leading-relaxed text-ink-muted">{s.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <ol className="relative flex flex-col gap-14 border-l border-line/80 lg:gap-0 lg:border-l-0">
            <Step index={0} active={active === 0} onActive={setActive}>{() => <CollectVisual />}</Step>
            <Step index={1} active={active === 1} onActive={setActive}>{(play) => (featured ? <ForecastVisual s={featured} play={play} /> : null)}</Step>
            <Step index={2} active={active === 2} onActive={setActive}>{(play) => (featured ? <WarnVisual s={featured} play={play} /> : null)}</Step>
            <Step index={3} active={active === 3} onActive={setActive}>{(play) => <ActVisual play={play} />}</Step>
          </ol>
        </div>
      </div>
    </section>
  )
}
