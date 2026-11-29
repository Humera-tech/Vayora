/**
 * "Proof, not promises" — published test metrics (unseen winter 2024–25) and one real
 * replayed forecast drawn against what actually happened.
 */
import { useRef } from 'react'
import type { LandingMetrics, ReplayStory } from '../../api/public'
import { AQI_COLORS } from '../../utils/aqiColors'
import { bandPath, CONTAINER, CountUp, FadeUp, linePath, SectionHead, useCountUp, useInView, yOf, type ChartBox } from './shared'

const storyDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })
const storyHourFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true })

/** "10 Dec 2025, 6 PM" */
function storyStamp(iso: string): string {
  const d = new Date(iso)
  return `${storyDateFmt.format(d)}, ${storyHourFmt.format(d).replace(':00', '')}`
}

function ErrorBars({ m, go }: { m: LandingMetrics; go: boolean }) {
  const model = m.test_mae ?? 0
  const base = m.persistence_mae ?? 0
  const scale = Math.max(model, base) || 1
  const rows = [
    { label: 'Vayora', value: model, color: 'var(--v-gold)', text: 'text-ink' },
    { label: 'Persistence · “tomorrow = today”', value: base, color: 'var(--v-surface)', text: 'text-ink-muted' },
  ]
  return (
    <div className="rounded-3xl border border-line/70 bg-base/35 p-7 sm:p-9">
      <p className="eyebrow">Average error · AQI points · lower is better</p>
      <div className="mt-7 space-y-6">
        {rows.map((r, i) => (
          <div key={r.label}>
            <div className="flex items-baseline justify-between gap-4">
              <span className={`text-sm ${r.text}`}>{r.label}</span>
              <span className="font-display text-[2.4rem] leading-none font-medium text-ink">
                <CountUp to={r.value} decimals={1} start={go} />
              </span>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-line/40">
              <div
                className="lp-bar h-full rounded-full"
                style={{ width: `${(r.value / scale) * 100}%`, backgroundColor: r.color, transform: go ? 'scaleX(1)' : 'scaleX(0)', transitionDelay: `${i * 160}ms` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Tile({ label, value, decimals = 0, suffix = '%', hint, go, delay }: { label: string; value: number | null; decimals?: number; suffix?: string; hint: string; go: boolean; delay: number }) {
  return (
    <FadeUp delay={delay}>
      <div className="h-full rounded-3xl border border-line/70 bg-base/35 p-6">
        <p className="eyebrow">{label}</p>
        <p className="mt-4 font-display text-[3.2rem] leading-none font-medium text-ink">
          {value != null ? <CountUp to={value} decimals={decimals} suffix={suffix} start={go} /> : '—'}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">{hint}</p>
      </div>
    </FadeUp>
  )
}

function StoryChart({ s, go }: { s: ReplayStory; go: boolean }) {
  const box: ChartBox = { w: 560, h: 220, max: 520, pad: 8 }
  const peakIdx = s.actual.findIndex((v) => v === s.peak_actual)
  const peakX = peakIdx >= 0 ? 8 + (peakIdx / Math.max(1, s.actual.length - 1)) * (box.w - 16) : null
  return (
    <figure>
      <svg viewBox={`0 0 ${box.w} ${box.h}`} className="h-auto w-full" role="img" aria-label={`Forecast range versus observed AQI at ${s.name}; observed peak ${s.peak_actual}`}>
        <line x1="0" x2={box.w} y1={yOf(400, box)} y2={yOf(400, box)} stroke={AQI_COLORS.Severe} strokeOpacity="0.7" strokeDasharray="3 5" />
        <text x={box.w - 4} y={yOf(400, box) - 6} textAnchor="end" fontSize="10" fill="var(--v-text-2)">Severe · 400</text>
        <path d={bandPath(s.p10, s.p90, box)} fill="var(--v-gold)" className={`lp-band ${go ? 'is-in' : ''}`} />
        <path d={linePath(s.p50, box)} fill="none" stroke="var(--v-gold)" strokeWidth="1.6" pathLength={1} className={`lp-draw lp-draw-slow ${go ? 'is-in' : ''}`} />
        <path d={linePath(s.actual, box)} fill="none" stroke="var(--v-text)" strokeWidth="1.6" pathLength={1} className={`lp-draw lp-draw-slow lp-draw-late ${go ? 'is-in' : ''}`} />
        {peakX != null && (
          <g className={`lp-band-solid ${go ? 'is-in' : ''}`}>
            <circle cx={peakX} cy={yOf(s.peak_actual, box)} r="4" fill="var(--v-text)" />
            <text x={peakX + 8} y={yOf(s.peak_actual, box) + 14} fontSize="11" fill="var(--v-text)">{s.peak_actual}</text>
          </g>
        )}
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.7rem] text-ink-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-gold/25" aria-hidden="true" />Forecast range (P10–P90)</span>
        <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-gold" aria-hidden="true" />Forecast P50</span>
        <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-ink" aria-hidden="true" />What happened</span>
      </figcaption>
    </figure>
  )
}

export default function ProofSection({ metrics, story }: { metrics: LandingMetrics | null; story: ReplayStory | null }) {
  const barsRef = useRef<HTMLDivElement>(null)
  const tilesRef = useRef<HTMLDivElement>(null)
  const storyRef = useRef<HTMLDivElement>(null)
  const barsIn = useInView(barsRef, { threshold: 0.35 }) && metrics !== null
  const tilesIn = useInView(tilesRef, { threshold: 0.25 }) && metrics !== null
  const storyIn = useInView(storyRef, { threshold: 0.3 }) && story !== null
  const prob = useCountUp(story ? Math.round(story.prob_severe * 100) : 0, storyIn)

  const pct = (v: number | null | undefined) => (v == null ? null : v * 100)

  return (
    <section id="proof" aria-labelledby="proof-title" className="scroll-mt-16 py-28 sm:py-36">
      <div className={CONTAINER}>
        <SectionHead id="proof-title" eyebrow="Tested on unseen winter 2024–25" title={<>We publish how often <span className="italic text-accent-soft">we’re right.</span></>}>
          Every number below comes from October 2024 to February 2025, a season the model never trained on, across Delhi’s core stations.
        </SectionHead>

        <div ref={barsRef} className="mt-14">
          {metrics ? <ErrorBars m={metrics} go={barsIn} /> : <div className="h-[230px] animate-pulse rounded-3xl bg-surface/30" />}
        </div>

        <div ref={tilesRef} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile go={tilesIn} delay={0} label="Skill vs persistence" value={metrics?.skill_pct ?? null} hint="less error than assuming tomorrow equals today." />
          <Tile go={tilesIn} delay={90} label="Severe hours caught" value={pct(metrics?.severe_hit_rate)} hint="of Severe hours were flagged in advance." />
          <Tile
            go={tilesIn}
            delay={180}
            label="False alarms"
            value={pct(metrics?.false_alarm_rate)}
            hint={metrics?.persistence_false_alarm_rate != null ? `of Severe warnings were false alarms, vs ${Math.round(metrics.persistence_false_alarm_rate * 100)}% for persistence.` : 'of Severe warnings did not come true.'}
          />
          <Tile go={tilesIn} delay={270} label="P10–P90 coverage" value={pct(metrics?.coverage)} hint="of real outcomes fell inside the forecast range (target 80%)." />
        </div>

        {story && (
          <FadeUp className="mt-16">
            <div ref={storyRef} className="grid gap-10 rounded-3xl border border-line/70 bg-base/35 p-7 sm:p-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
              <div>
                <p className="eyebrow">A real replay</p>
                <p className="mt-5 font-display text-[1.7rem] leading-[1.3] text-ink sm:text-[2rem]">
                  <span className="text-ink-muted">{storyStamp(story.issued_at)}.</span> {story.name} reads{' '}
                  <span className="tabular-nums">{story.aqi_now ?? '—'}</span>
                  {story.category_now && <span className="text-ink-muted"> ({story.category_now})</span>}.{' '}
                  Vayora: <span className="italic text-accent-soft tabular-nums">{Math.round(prob)}% chance of Severe.</span>{' '}
                  {story.hours_to_peak} hours later: <span className="tabular-nums">{story.peak_actual}</span>.
                </p>
              </div>
              <StoryChart s={story} go={storyIn} />
            </div>
          </FadeUp>
        )}

        <p className="mt-6 text-xs text-ink-muted">Replay uses observed weather; live accuracy may be slightly lower.</p>
      </div>
    </section>
  )
}
