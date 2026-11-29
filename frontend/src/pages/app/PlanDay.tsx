/**
 * PlanDay (/app/plan) — "when is the air cleanest for what I want to do?"
 * Pick a station, activity, duration and range; GET /plan/best-times slides a window
 * over the forecast P50 and returns the 3 best windows + the one to avoid. They are
 * outlined on the risk strip (green = best, red = avoid) and listed as cards, with
 * activity-specific advice.
 */
import { useCallback, useState } from 'react'
import { getBestTimes, type Activity, type PlanDuration, type PlanRange, type PlanWindow } from '../../api/plan'
import Skeleton from '../../components/common/Skeleton'
import AqiBadge from '../../components/common/AqiBadge'
import { EmptyPanel, ErrorState } from '../../components/common/StatePanels'
import RiskStrip, { type StripHighlight } from '../../components/dashboard/RiskStrip'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import StationPicker from '../../components/forecast/StationPicker'
import NavIcon from '../../components/layout/NavIcon'
import { useApiResource } from '../../hooks/useApiResource'
import { useShell } from '../../hooks/useShell'
import { AQI_COLORS } from '../../utils/aqiColors'
import { isInactive } from '../../utils/dataStatus'
import { formatDateTime, formatPercent, formatWindow } from '../../utils/formatters'
import BeforeYouGo from '../../components/health/BeforeYouGo'
import HealthProfilePicker from '../../components/health/HealthProfilePicker'
import { getAqiCategory, type AqiCategory } from '../../utils/aqiColors'
import { categoryRank, type TripMode } from '../../utils/healthPrecautions'
import type { ForecastPoint } from '../../types'

const ACTIVITIES: readonly { value: Activity; label: string }[] = [
  { value: 'walk', label: 'Walk / jog' },
  { value: 'commute', label: 'Commute' },
  { value: 'kids', label: 'Kids outdoor play' },
  { value: 'event', label: 'Outdoor event' },
]
const DURATIONS: readonly { value: PlanDuration; label: string }[] = [
  { value: 0.5, label: '30 min' },
  { value: 1, label: '1 h' },
  { value: 2, label: '2 h' },
]
const RANGES: readonly { value: PlanRange; label: string }[] = [
  { value: 24, label: '24 h' },
  { value: 48, label: '48 h' },
  { value: 72, label: '72 h' },
]

const ACTIVITY_MODE: Record<Activity, TripMode> = { walk: 'walk', commute: 'outdoor', kids: 'outdoor', event: 'outdoor' }

function inWindow(points: ForecastPoint[], w: PlanWindow): ForecastPoint[] {
  const s = Date.parse(w.start)
  const e = Date.parse(w.end)
  const hit = points.filter((p) => Date.parse(p.target_ts) >= s && Date.parse(p.target_ts) < e)
  return hit.length ? hit : points.filter((p) => Date.parse(p.target_ts) === s)
}

function windowMax(points: ForecastPoint[], w: PlanWindow): number {
  return Math.max(w.mean_aqi, ...inWindow(points, w).map((p) => p.p50))
}

/** Minutes per category inside the window (a 30 min window is its one forecast hour). */
function windowMinutes(points: ForecastPoint[], w: PlanWindow, durationH: number): Partial<Record<AqiCategory, number>> {
  const hit = inWindow(points, w)
  const each = hit.length ? (durationH * 60) / hit.length : 0
  const out: Partial<Record<AqiCategory, number>> = {}
  for (const p of hit) {
    const c = getAqiCategory(p.p50)
    out[c] = (out[c] ?? 0) + each
  }
  return out
}

function WindowCard({
  w,
  kind,
  rank,
  threshold,
  selected,
  onSelect,
}: {
  w: PlanWindow
  kind: 'best' | 'worst'
  rank?: number
  threshold: number
  selected: boolean
  onSelect: () => void
}) {
  const best = kind === 'best'
  const lead = best ? (rank === 0 ? 'Best time' : 'Also good') : 'Avoid'
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={[
        'w-full cursor-pointer rounded-2xl border p-5 text-left shadow-soft transition-shadow',
        selected ? 'ring-2 ring-accent-soft/70' : '',
        best ? (rank === 0 ? 'border-success/60 bg-success/5' : 'border-line/70 bg-base/40') : 'border-danger/50 bg-danger/5',
      ].join(' ')}
    >
      <p className="eyebrow">{lead}</p>
      <p className="mt-2 font-display text-[1.6rem] leading-tight text-ink">{formatWindow(w.start, w.end)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
        <span>AQI ~{Math.round(w.mean_aqi)}</span>
        <AqiBadge category={w.category} size="sm" showValue={false} />
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        Chance of Very Poor or worse: up to {formatPercent(w.max_prob_very_poor)}
        {w.max_prob_severe >= 0.05 && <> · Severe: up to {formatPercent(w.max_prob_severe)}</>}
      </p>
      {best && !w.ok && (
        <p className="mt-2 text-xs text-danger">Still above AQI {threshold} for this activity; consider staying indoors.</p>
      )}
      <span className="mt-3 block text-[0.68rem] text-ink-muted">{selected ? 'Shown in Before you go' : 'Show precautions for this time'}</span>
    </button>
  )
}

export default function PlanDay() {
  const { overview, selected, selectStation } = useShell()
  const [activity, setActivity] = useState<Activity>('walk')
  const [duration, setDuration] = useState<PlanDuration>(1)
  const [range, setRange] = useState<PlanRange>(24)

  const stations = (overview.data ?? []).map((o) => o.station)
  const stationId = selected?.station.id ?? null
  const station = stations.find((s) => s.id === stationId) ?? null

  const key = stationId === null ? null : `plan:${stationId}:${activity}:${duration}:${range}`
  const load = useCallback(
    (signal: AbortSignal) => getBestTimes({ station_id: stationId!, activity, duration_h: duration, hours: range }, signal),
    [stationId, activity, duration, range],
  )
  const { data, error, loading, reload } = useApiResource(key, load)

  const highlights: StripHighlight[] = data
    ? [
        ...data.best.map((w, i) => ({ start: w.start, end: w.end, tone: 'good' as const, label: `${i === 0 ? 'Best' : 'Good'}: ${formatWindow(w.start, w.end)}` })),
        ...(data.worst ? [{ start: data.worst.start, end: data.worst.end, tone: 'bad' as const, label: `Avoid: ${formatWindow(data.worst.start, data.worst.end)}` }] : []),
      ]
    : []
  const top = data?.best[0] ?? null
  // Window shown in "Before you go": a clicked card, else the best one.
  const [chosenStart, setChosenStart] = useState<string | null>(null)
  const chosen: PlanWindow | null = !data
    ? null
    : chosenStart?.startsWith('worst:')
      ? data.worst
      : (data.best.find((w) => w.start === chosenStart) ?? top)

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <p className="eyebrow">Plan your day</p>
      <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">When is the air cleanest?</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">
        Pick what you want to do and for how long. We scan the forecast for the cleanest slots, and the one to avoid.
      </p>

      {/* Controls */}
      <div className="mt-8 flex flex-col gap-4">
        <HealthProfilePicker question="Planning with a health condition?" />
        <div className="max-w-sm">
          {overview.loading ? (
            <Skeleton className="h-12" />
          ) : (
            <StationPicker stations={stations} selectedId={stationId} onSelect={selectStation} />
          )}
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:gap-6">
          <SegmentedControl label="Activity" options={ACTIVITIES} value={activity} onChange={setActivity} />
          <SegmentedControl label="Duration" options={DURATIONS} value={duration} onChange={setDuration} />
          <SegmentedControl label="Look ahead" options={RANGES} value={range} onChange={setRange} />
        </div>
      </div>

      <div className="mt-8">
        {stationId === null && !overview.loading ? (
          <EmptyPanel title="No station selected">Pick a station to plan around.</EmptyPanel>
        ) : station && isInactive(station) ? (
          <EmptyPanel title="No recent data">
            {station.name} hasn't reported recently, so there is no forecast to plan with. Please pick another station.
          </EmptyPanel>
        ) : error ? (
          <ErrorState title="We couldn't plan your day." message={error} onRetry={reload} />
        ) : loading || !data ? (
          <div className="space-y-4" aria-busy="true" aria-label="Finding the best times">
            <Skeleton className="h-28 rounded-2xl" />
            <div className="grid gap-4 md:grid-cols-3">
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
            </div>
          </div>
        ) : data.points.length === 0 ? (
          <EmptyPanel title="No forecast yet">There is no forecast for {data.station.name} in this range yet.</EmptyPanel>
        ) : (
          <div className="animate-fade-up space-y-6">
            {/* Headline */}
            {top && (
              <section className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft sm:p-6" aria-live="polite">
                <p className="text-[1.05rem] text-ink">
                  <span className="font-semibold">Best time:</span> {formatWindow(top.start, top.end)} · AQI ~{Math.round(top.mean_aqi)} ({top.category})
                </p>
                {data.worst && (
                  <p className="mt-1 text-sm text-ink-muted">
                    Avoid {formatWindow(data.worst.start, data.worst.end)}, when AQI is expected near {Math.round(data.worst.mean_aqi)} ({data.worst.category}).
                  </p>
                )}

                <div className="mt-6">
                  <RiskStrip points={data.points} risk={null} highlights={highlights} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-3 w-4 rounded-[3px] border-2" style={{ borderColor: 'var(--v-success)' }} />
                    Best windows
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-3 w-4 rounded-[3px] border-2" style={{ borderColor: 'var(--v-danger)' }} />
                    Time to avoid
                  </span>
                  <span>
                    Station: {data.station.name} · {data.mode === 'replay' ? 'replay of the forecast' : 'forecast'} issued{' '}
                    {data.issued_at ? `${formatDateTime(data.issued_at)} IST` : '—'}
                  </span>
                </div>
              </section>
            )}

            {/* Cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {data.best.map((w, i) => (
                <WindowCard
                  key={w.start}
                  w={w}
                  kind="best"
                  rank={i}
                  threshold={data.threshold}
                  selected={chosen?.start === w.start}
                  onSelect={() => setChosenStart(w.start)}
                />
              ))}
              {data.worst && (
                <WindowCard
                  w={data.worst}
                  kind="worst"
                  threshold={data.threshold}
                  selected={chosen === data.worst}
                  onSelect={() => setChosenStart(`worst:${data.worst!.start}`)}
                />
              )}
            </div>

            {chosen && (
              <BeforeYouGo
                avgAqi={chosen.mean_aqi}
                maxAqi={windowMax(data.points, chosen)}
                durationMin={duration * 60}
                mode={ACTIVITY_MODE[activity]}
                breakdown={windowMinutes(data.points, chosen, duration)}
                total={duration * 60}
                unit="min"
                where="in this window"
                suggestion={
                  top && chosen !== top && categoryRank(top.category) < categoryRank(chosen.category)
                    ? {
                        text: `Go at ${formatWindow(top.start, top.end)} instead: AQI ~${Math.round(top.mean_aqi)} (${top.category}).`,
                        actionLabel: 'Show that time',
                        onApply: () => setChosenStart(top.start),
                      }
                    : null
                }
              />
            )}
            {/* Advice */}
            <section className="flex gap-4 rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft">
              <span className="mt-0.5 shrink-0 text-gold">
                <NavIcon name="act" size={20} />
              </span>
              <div className="text-sm">
                <p className="font-medium text-ink">{data.activity_label}</p>
                <p className="mt-1 text-ink-muted">{data.advice}</p>
                {data.daytime_only && <p className="mt-1 text-ink-muted">Only daytime slots (06:00–20:00) are suggested for this activity.</p>}
                {data.daytime_fallback && (
                  <p className="mt-1 text-ink-muted">No daytime slot fits in this range, so night-time hours are included.</p>
                )}
                {top && top.mean_aqi > data.threshold && (
                  <p className="mt-2 flex items-center gap-2 text-ink">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: AQI_COLORS[top.category] }} />
                    Even the best slot is above AQI {data.threshold}. An indoor alternative is the safer choice.
                  </p>
                )}
              </div>
            </section>

            <p className="text-xs text-ink-muted">Based on forecast; check the live value before going.</p>
          </div>
        )}
      </div>
    </main>
  )
}
