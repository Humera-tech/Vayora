/**
 * GrapCountdown (/app/admin/grap, admins only) — city-wide GRAP stage now and over the
 * next 72 h (GET /admin/grap): current-stage card, countdown to the next likely stage,
 * an hourly stage timeline with per-stage probability rows, the stations driving the
 * peak, and a stage-wise checklist of typical measures.
 */
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { getGrap, type Grap, type GrapStage } from '../../api/municipal'
import ConsoleHeader from '../../components/admin/ConsoleHeader'
import AqiBadge from '../../components/common/AqiBadge'
import Skeleton from '../../components/common/Skeleton'
import { EmptyPanel, ErrorState } from '../../components/common/StatePanels'
import { useApiResource } from '../../hooks/useApiResource'
import { formatDateTime, formatDayTime, formatPercent, formatWeekday, istHour } from '../../utils/formatters'
import { countdownText, STAGE_COLORS, STAGE_ORDER, stageLabel } from '../../utils/grap'
import { forecastPathFor } from '../../utils/selectedStation'

function Timeline({ data }: { data: Grap }) {
  const [hover, setHover] = useState<number | null>(null)
  const hours = data.hours
  const n = hours.length
  const h = hover != null ? hours[hover] : null
  const days = hours.map((x, i) => ({ i, x })).filter(({ x }) => istHour(x.target_ts) === 0)

  return (
    <div onMouseLeave={() => setHover(null)}>
      <div className="relative pt-8">
        {h && hover != null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-base px-2.5 py-1 text-xs text-ink shadow-soft"
            style={{ left: `${((hover + 0.5) / n) * 100}%` }}
          >
            {formatDayTime(h.target_ts)} · city ~{Math.round(h.mean_p50)} · {stageLabel(h.stage)}
          </div>
        )}
        <div className="flex h-8 gap-px" role="img" aria-label={`City-wide GRAP stage for the next ${n} hours`}>
          {hours.map((x, i) => (
            <span
              key={x.target_ts}
              onMouseEnter={() => setHover(i)}
              className="flex-1 rounded-[1px]"
              style={{ backgroundColor: x.stage ? STAGE_COLORS[x.stage] : 'var(--v-surface)', opacity: hover != null && hover !== i ? 0.75 : 1 }}
            />
          ))}
        </div>
      </div>

      {/* Probability rows */}
      <div className="mt-3 space-y-1" aria-hidden="true">
        {STAGE_ORDER.map((s) => (
          <div key={s} className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-[0.65rem] text-ink-muted">P(Stage {s})</span>
            <div className="flex h-2 flex-1 gap-px">
              {hours.map((x) => (
                <span key={x.target_ts} className="flex-1" style={{ backgroundColor: STAGE_COLORS[s], opacity: Math.max(0.04, x.prob[s]) }} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div aria-hidden="true" className="relative mt-3 ml-[4.5rem] h-4 text-[0.68rem] text-ink-muted">
        {days.map(({ i, x }) => (
          <span key={x.target_ts} className="absolute -translate-x-1/2" style={{ left: `${(i / n) * 100}%` }}>
            {formatWeekday(x.target_ts)}
          </span>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm" style={{ backgroundColor: 'var(--v-surface)' }} />
          Below Stage I
        </span>
        {data.thresholds.map((t) => (
          <span key={t.stage} className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm" style={{ backgroundColor: STAGE_COLORS[t.stage] }} />
            Stage {t.stage} · AQI &gt; {t.above}
          </span>
        ))}
      </div>
    </div>
  )
}

function Checklist({ data }: { data: Grap }) {
  const [done, setDone] = useState<Record<string, boolean>>({})
  const relevant = new Set<GrapStage>([...(data.current.stage ? [data.current.stage] : []), ...(data.next ? [data.next.stage] : [])])
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {STAGE_ORDER.map((s) => (
        <section
          key={s}
          aria-labelledby={`grap-stage-${s}`}
          className={`rounded-2xl border p-5 ${relevant.has(s) ? 'border-accent-soft bg-base/60' : 'border-line/70 bg-base/30'}`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 id={`grap-stage-${s}`} className="flex items-center gap-2 text-sm font-semibold text-ink">
              <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: STAGE_COLORS[s] }} />
              Stage {s}
            </h3>
            {data.current.stage === s && <span className="text-xs text-ink">In force now</span>}
            {data.next?.stage === s && <span className="text-xs text-ink">Next likely</span>}
          </div>
          <ul className="mt-3 space-y-2">
            {data.measures[s].map((m) => {
              const k = `${s}:${m}`
              return (
                <li key={k}>
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-muted">
                    <input
                      type="checkbox"
                      checked={!!done[k]}
                      onChange={(e) => setDone((d) => ({ ...d, [k]: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[var(--v-gold)]"
                    />
                    <span className={done[k] ? 'text-ink line-through decoration-ink-muted/50' : ''}>{m}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function GrapCountdown() {
  const load = useCallback((signal: AbortSignal) => getGrap(signal), [])
  const { data, error, loading, reload } = useApiResource('admin-grap', load)
  const stage = data?.current.stage ?? null

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <ConsoleHeader title="GRAP countdown">
        City-wide stage from the mean forecast across live stations, with the chance of crossing each threshold.
      </ConsoleHeader>

      <div className="mt-8">
        {error ? (
          <ErrorState title="We couldn't load the GRAP outlook." message={error} onRetry={reload} />
        ) : loading || !data ? (
          <div className="space-y-4">
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : data.hours.length === 0 && data.current.city_aqi == null ? (
          <EmptyPanel title="No live data">There is no current reading or forecast to derive a GRAP stage from.</EmptyPanel>
        ) : (
          <div className="animate-fade-up space-y-6">
            {/* Current stage + countdown */}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <section className="relative overflow-hidden rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft">
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: stage ? STAGE_COLORS[stage] : 'var(--v-surface)' }} />
                <p className="eyebrow">In force now (estimate)</p>
                <p className="mt-2 font-display text-[3.6rem] leading-none font-medium text-ink">{stageLabel(stage)}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                  <span>City AQI ~{data.current.city_aqi != null ? Math.round(data.current.city_aqi) : '—'}</span>
                  {data.current.category && <AqiBadge category={data.current.category} size="sm" />}
                  <span>· {data.current.stations} stations</span>
                </div>
                <p className="mt-3 text-xs text-ink-muted">
                  {data.mode === 'replay' ? 'Replay of the forecast' : 'Forecast'} issued {data.issued_at ? `${formatDateTime(data.issued_at)} IST` : '—'}
                </p>
              </section>

              <section className="rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft" aria-live="polite">
                <p className="eyebrow">Countdown</p>
                <p className="mt-2 font-display text-[1.9rem] leading-tight text-ink">
                  {data.next ? countdownText(data.next) : 'No escalation likely in the next 72 h'}
                </p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {data.escalations.map((e) => (
                    <li key={e.stage} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-ink-muted">
                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: STAGE_COLORS[e.stage] }} />
                        Stage {e.stage} (AQI &gt; {e.threshold})
                      </span>
                      <span className="text-ink tabular-nums">
                        {e.max_prob != null ? `max ${formatPercent(e.max_prob)}` : '—'}
                        {e.max_prob_at && e.max_prob != null && e.max_prob >= 0.05 && (
                          <span className="ml-1.5 text-xs text-ink-muted">{formatDayTime(e.max_prob_at)}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Timeline */}
            {data.hours.length > 0 && (
              <section className="rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft">
                <p className="eyebrow">Next 72 hours</p>
                <h2 className="mt-1 font-display text-[1.55rem] leading-tight font-medium text-ink">Stage timeline</h2>
                {data.peak && (
                  <p className="mt-1 text-sm text-ink-muted">
                    City peak ~{Math.round(data.peak.mean_p50)} at {formatDayTime(data.peak.target_ts)} ({stageLabel(data.peak.stage)}).
                  </p>
                )}
                <div className="mt-5">
                  <Timeline data={data} />
                </div>
              </section>
            )}

            {/* Drivers */}
            {data.drivers.length > 0 && (
              <section className="rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft">
                <p className="eyebrow">Driving the peak</p>
                <h2 className="mt-1 font-display text-[1.55rem] leading-tight font-medium text-ink">Top contributing stations</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <caption className="sr-only">Stations with the highest forecast AQI at the city peak</caption>
                    <thead className="text-[0.68rem] tracking-[0.16em] text-ink-muted uppercase">
                      <tr>
                        <th scope="col" className="py-2 pr-4 font-medium">Station</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">At city peak</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">vs city</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">72 h max</th>
                        <th scope="col" className="py-2 text-right font-medium">Max P(Severe)</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {data.drivers.map((d) => (
                        <tr key={d.station_id} className="border-t border-line/50">
                          <td className="py-2.5 pr-4">
                            <Link to={forecastPathFor(d.station_id)} className="text-ink underline-offset-4 hover:underline">
                              {d.name}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-4 text-right">
                            <AqiBadge aqi={Math.round(d.p50_at_peak)} size="sm" className="justify-end" />
                          </td>
                          <td className="py-2.5 pr-4 text-right text-ink-muted">
                            {d.above_city > 0 ? '+' : ''}
                            {Math.round(d.above_city)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-ink">{Math.round(d.max_p50_72h)}</td>
                          <td className="py-2.5 text-right text-ink-muted">{formatPercent(d.max_prob_severe)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Checklist */}
            <section>
              <p className="eyebrow">Typical measures</p>
              <h2 className="mt-1 mb-4 font-display text-[1.55rem] leading-tight font-medium text-ink">Stage-wise checklist</h2>
              <Checklist data={data} />
            </section>

            <p className="text-xs text-ink-muted">
              Thresholds/measures per CAQM GRAP; verify the current schedule. Stages here are estimates from the forecast, not official
              declarations.
            </p>
          </div>
        )}
      </div>
    </main>
  )
}
