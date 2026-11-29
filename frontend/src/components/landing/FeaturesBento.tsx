/**
 * Features — asymmetric bento grid. One large tile (72-hour forecast) plus five smaller
 * ones, each with a pure SVG/CSS illustration. AQI colours appear only where they stand
 * for data; SOS red appears only in the SOS tile.
 */
import type { ReactNode } from 'react'
import type { FeaturedStation } from '../../api/public'
import { AQI_COLORS } from '../../utils/aqiColors'
import NavIcon from '../layout/NavIcon'
import { bandPath, CONTAINER, FadeUp, linePath, SectionHead, yOf, type ChartBox } from './shared'

function Tile({ title, body, children, className = '', delay = 0 }: { title: string; body: string; children: ReactNode; className?: string; delay?: number }) {
  return (
    <FadeUp delay={delay} className={className}>
      <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line/70 bg-base/35 transition-[transform,border-color,box-shadow] duration-500 ease-out hover:-translate-y-1 hover:border-accent/70 hover:shadow-soft">
        <div className="relative flex-1 p-6 pb-0" aria-hidden="true">
          {children}
        </div>
        <div className="p-6">
          <h3 className="text-[0.98rem] font-semibold text-ink">{title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{body}</p>
        </div>
      </article>
    </FadeUp>
  )
}

function ForecastArt({ s }: { s: FeaturedStation | null }) {
  const box: ChartBox = { w: 600, h: 260, max: 500, pad: 4 }
  const days = ['Today', 'Tomorrow', 'Day 3']
  return (
    <div className="flex h-full min-h-[260px] flex-col">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-[2.6rem] leading-none text-ink tabular-nums">{s ? Math.max(...s.sparkline_p50) : '—'}</p>
        <p className="text-xs text-ink-muted">peak in 72h{s ? ` · ${s.name}` : ''}</p>
      </div>
      <svg viewBox={`0 0 ${box.w} ${box.h}`} preserveAspectRatio="none" className="mt-4 w-full flex-1">
        {[100, 200, 300, 400].map((v) => (
          <line key={v} x1="0" x2={box.w} y1={yOf(v, box)} y2={yOf(v, box)} stroke="var(--v-border)" strokeOpacity="0.55" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
        ))}
        {[1, 2].map((d) => (
          <line key={d} x1={(box.w / 3) * d} x2={(box.w / 3) * d} y1="0" y2={box.h} stroke="var(--v-border)" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />
        ))}
        {s && (
          <>
            <path d={bandPath(s.p10, s.p90, box)} fill="var(--v-gold)" opacity="0.16" />
            <path d={linePath(s.sparkline_p50, box)} fill="none" stroke="var(--v-gold)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      <div className="mt-2 grid grid-cols-3 text-[0.65rem] tracking-wider text-ink-muted uppercase">
        {days.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
    </div>
  )
}

function MapArt() {
  const glows = [
    { x: 72, y: 38, r: 46, c: AQI_COLORS.Severe },
    { x: 34, y: 58, r: 40, c: AQI_COLORS['Very Poor'] },
    { x: 58, y: 70, r: 34, c: AQI_COLORS.Poor },
    { x: 22, y: 28, r: 30, c: AQI_COLORS.Moderate },
  ]
  return (
    <div className="relative h-36 overflow-hidden rounded-2xl">
      {glows.map((g, i) => (
        <span
          key={i}
          className="absolute rounded-full blur-2xl"
          style={{ left: `${g.x}%`, top: `${g.y}%`, width: g.r * 2, height: g.r * 2, transform: 'translate(-50%,-50%)', backgroundColor: g.c, opacity: 0.32 }}
        />
      ))}
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <defs>
          <pattern id="lp-dots" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="var(--v-text-2)" opacity="0.45" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#lp-dots)" />
      </svg>
      {[
        [72, 38],
        [34, 58],
        [58, 70],
        [22, 28],
      ].map(([x, y], i) => (
        <span key={i} className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-canvas" style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
    </div>
  )
}

function AlertArt() {
  return (
    <div className="flex h-36 flex-col items-start justify-center gap-4">
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-line text-gold">
        <NavIcon name="bell" size={22} />
      </span>
      <span className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-canvas/60 px-3 py-1.5 text-xs text-ink">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: AQI_COLORS.Severe }} />
        72% · Severe · Thu 02:00
      </span>
    </div>
  )
}

function ComplaintArt() {
  return (
    <div className="flex h-36 items-center gap-4">
      <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-line/80 bg-surface/50">
        <svg viewBox="0 0 96 112" className="absolute inset-0 h-full w-full">
          <path d="M0 86 L28 58 L46 74 L66 50 L96 80 V112 H0Z" fill="var(--v-border)" opacity="0.8" />
          <circle cx="70" cy="28" r="9" fill="var(--v-accent)" opacity="0.6" />
          <path d="M36 52 q4 -10 0 -18 q-4 -8 2 -14" fill="none" stroke="var(--v-text-2)" strokeWidth="1.2" opacity="0.7" />
        </svg>
        <span className="absolute right-2 bottom-2 text-gold">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5Z" /></svg>
        </span>
      </div>
      <div className="flex flex-col gap-2 text-[0.7rem]">
        <span className="w-fit rounded-full border border-line/80 px-2.5 py-1 text-ink-muted">Submitted</span>
        <span className="w-fit rounded-full border border-accent-soft/70 px-2.5 py-1 text-ink">In progress</span>
        <span className="w-fit rounded-full border border-line/80 px-2.5 py-1 text-ink-muted">Resolved</span>
      </div>
    </div>
  )
}

function SosArt() {
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <div className="flex h-36 items-center justify-center">
      <div className="relative h-[92px] w-[92px]">
        <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90">
          <circle cx="46" cy="46" r={r} fill="none" stroke="var(--v-border)" strokeWidth="2" />
          <circle cx="46" cy="46" r={r} fill="none" stroke="var(--v-sos)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${c * 0.68} ${c}`} className="lp-sos-arc" />
        </svg>
        <span className="absolute inset-[18px] flex items-center justify-center rounded-full bg-sos text-[0.8rem] font-semibold tracking-[0.18em] text-white">SOS</span>
      </div>
    </div>
  )
}

function TrustArt() {
  return (
    <div className="flex h-36 flex-col justify-center gap-4">
      {[
        { label: 'Vayora', w: 65, c: 'var(--v-gold)' },
        { label: 'Persistence', w: 100, c: 'var(--v-surface)' },
      ].map((b) => (
        <div key={b.label}>
          <p className="text-[0.65rem] tracking-wider text-ink-muted uppercase">{b.label}</p>
          <div className="mt-1.5 h-2 rounded-full bg-line/40">
            <div className="h-full rounded-full" style={{ width: `${b.w}%`, backgroundColor: b.c }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function FeaturesBento({ featured }: { featured: FeaturedStation | null }) {
  return (
    <section id="forecast" aria-labelledby="features-title" className="scroll-mt-16 border-y border-line/60 bg-base/25 py-28 sm:py-36">
      <div className={CONTAINER}>
        <SectionHead id="features-title" eyebrow="What you get" title={<>Everything you need <span className="italic text-accent-soft">on a bad-air day.</span></>} />

        <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-[auto_auto_auto]">
          <Tile className="md:col-span-2 lg:row-span-2" title="72-hour forecast" body="Hour-by-hour AQI for every station, with an honest P10–P90 range instead of a single guess.">
            <ForecastArt s={featured} />
          </Tile>
          <Tile delay={90} title="Live AQI map" body="Stations plus an interpolated surface, so you can see the air between monitors.">
            <MapArt />
          </Tile>
          <Tile delay={180} title="Early alerts" body="The chance of Severe air, and exactly when it is likely to arrive.">
            <AlertArt />
          </Tile>
          <Tile title="Citizen complaints" body="Report burning or dust with a photo and a pin, then track it to resolution.">
            <ComplaintArt />
          </Tile>
          <Tile delay={90} title="SOS" body="Hold for three seconds to alert the people you trust in an emergency.">
            <SosArt />
          </Tile>
          <Tile delay={180} title="Trust Meter" body="See how accurate the model really is, overall and station by station.">
            <TrustArt />
          </Tile>
        </div>
      </div>
    </section>
  )
}
