/**
 * TrustMeter (/app/trust) — how good the forecast is, honestly.
 * Top: live performance from the forecast log (GET /model/live-metrics, /model/live-series).
 * Below, the backtest on unseen winter 2024–25: headline test metrics, MAE by horizon (model vs persistence), a replay episode
 * (P50 + band vs what actually happened, from the forecast endpoint's actuals) and a
 * per-station table. Data: GET /api/model/metrics and GET /api/forecast/{id}.
 */
import { useCallback, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import ForecastChart from '../../components/charts/ForecastChart'
import LiveSeriesChart from '../../components/charts/LiveSeriesChart'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import Skeleton from '../../components/common/Skeleton'
import { getLiveMetrics, getLiveSeries, getModelMetrics, type LiveMetrics, type LiveSeries } from '../../api/model'
import { useApiResource } from '../../hooks/useApiResource'
import { useForecast, HISTORY_HOURS } from '../../hooks/useForecast'
import { useShell } from '../../hooks/useShell'
import type { ForecastPoint, ModelMetrics, Reading } from '../../types'
import { formatDateTime, formatPercent } from '../../utils/formatters'

const AXIS_TICK = { fill: 'var(--v-text-2)', fontSize: 11 }

function pct(v: number | null | undefined): string {
  return v == null ? '—' : formatPercent(v)
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line/70 bg-base/50 p-4 shadow-soft">
      <p className="text-[0.72rem] text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-[2rem] leading-none text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-1.5 text-[0.7rem] text-ink-muted">{hint}</p>}
    </div>
  )
}

function Panel({ title, eyebrow, children, aside }: { title: string; eyebrow?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 className="mt-1 font-display text-[1.6rem] leading-tight font-medium text-ink">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

// --- Chart 1: MAE by horizon ------------------------------------------------------

interface BarTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: { block: string; model: number | null; persistence: number | null } }>
}

function BarTip({ active, payload }: BarTooltipProps) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="glass rounded-xl border border-line px-3 py-2 text-xs shadow-soft">
      <p className="font-medium text-ink">{row.block} ahead</p>
      <p className="mt-1 text-ink-muted">
        Model <span className="font-semibold text-ink tabular-nums">{row.model?.toFixed(1) ?? '—'}</span> · Persistence{' '}
        <span className="font-semibold text-ink tabular-nums">{row.persistence?.toFixed(1) ?? '—'}</span>
      </p>
    </div>
  )
}

function HorizonChart({ metrics }: { metrics: ModelMetrics }) {
  const data = (metrics.test_by_horizon ?? []).map((h) => ({ block: h.block, model: h.mae, persistence: h.persistence_mae }))
  if (!data.length) return <p className="text-sm text-ink-muted">Per-horizon results aren't available.</p>
  return (
    <>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 18, right: 8, bottom: 0, left: -12 }} barGap={6} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--v-border)" strokeOpacity={0.45} />
            <XAxis dataKey="block" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--v-border)' }} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} />
            <Tooltip content={<BarTip />} cursor={{ fill: 'var(--v-surface)', fillOpacity: 0.25 }} isAnimationActive={false} />
            <Bar dataKey="model" name="Model" fill="var(--v-gold)" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="model" position="top" fill="var(--v-text)" fontSize={11} formatter={(v: unknown) => (typeof v === 'number' ? v.toFixed(0) : '')} />
            </Bar>
            <Bar dataKey="persistence" name="Persistence" fill="var(--v-text-2)" fillOpacity={0.45} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="persistence" position="top" fill="var(--v-text-2)" fontSize={11} formatter={(v: unknown) => (typeof v === 'number' ? v.toFixed(0) : '')} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-muted">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-gold" />
          Vayora model (P50)
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-ink-muted/45" />
          Persistence ("same as now")
        </li>
      </ul>
    </>
  )
}

// --- Chart 2: replay episode -------------------------------------------------------

function episodeMae(points: ForecastPoint[], actuals: Reading[]): { mae: number; hours: number } | null {
  const p50 = new Map(points.map((p) => [Date.parse(p.target_ts), p.p50]))
  let sum = 0
  let n = 0
  for (const a of actuals) {
    const f = p50.get(Date.parse(a.ts))
    if (f != null) {
      sum += Math.abs(f - a.aqi)
      n += 1
    }
  }
  return n ? { mae: sum / n, hours: n } : null
}

function ReplayEpisode() {
  const { overview, selected } = useShell()
  const [stationId, setStationId] = useState<number | null>(null)
  const id = stationId ?? selected?.station.id ?? null
  const fc = useForecast(id)
  const f = fc.data?.forecast
  const episode = f && f.mode === 'replay' ? episodeMae(f.points, f.actuals) : null
  const stations = (overview.data ?? []).filter((o) => o.issued_at)

  const picker = stations.length > 0 && id !== null && (
    <select
      aria-label="Station"
      value={id}
      onChange={(e) => setStationId(Number(e.target.value))}
      className="h-10 cursor-pointer rounded-xl border border-line bg-canvas/50 px-3 text-sm text-ink outline-none hover:border-accent/70 focus:border-accent-soft"
    >
      {stations.map((o) => (
        <option key={o.station.id} value={o.station.id}>
          {o.station.name}
        </option>
      ))}
    </select>
  )

  return (
    <Panel eyebrow="Replay episode" title="Forecast vs what happened" aside={picker}>
      {fc.loading || overview.loading ? (
        <Skeleton className="h-[320px]" />
      ) : fc.error ? (
        <p className="text-sm text-danger">{fc.error}</p>
      ) : !f || !f.issued_at || f.points.length === 0 ? (
        <p className="text-sm text-ink-muted">No forecast is available for this station.</p>
      ) : (
        <>
          <ForecastChart
            points={f.points}
            history={fc.data!.history}
            issuedAt={f.issued_at}
            rangeHours={72}
            now={Date.parse(f.issued_at)}
            historyHours={HISTORY_HOURS}
            actuals={f.actuals}
            nowLabel="Issued"
          />
          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3 border-t border-line/60 pt-4 text-sm">
            {f.mode === 'replay' ? (
              <p className="text-ink-muted">
                Issued {formatDateTime(f.issued_at)} IST · thin ink line = actual AQI
              </p>
            ) : (
              <p className="text-ink-muted">This station's forecast is live, so there's nothing to compare against yet.</p>
            )}
            {episode && (
              <p>
                <span className="text-ink-muted">Episode MAE </span>
                <span className="font-display text-2xl text-ink tabular-nums">{Math.round(episode.mae)}</span>
                <span className="text-xs text-ink-muted"> over {episode.hours} h</span>
              </p>
            )}
          </div>
        </>
      )}
    </Panel>
  )
}


// --- Live performance (forecast_log) ------------------------------------------------------

const LEADS: readonly { value: 6 | 24 | 48; label: string }[] = [
  { value: 6, label: '6 h ahead' },
  { value: 24, label: '24 h ahead' },
  { value: 48, label: '48 h ahead' },
]
const MIN_VERIFIED = 100

function LivePerformance() {
  const { selected } = useShell()
  const stationId = selected?.station.id ?? null
  const [lead, setLead] = useState<6 | 24 | 48>(24)
  const loadMetrics = useCallback((signal: AbortSignal) => getLiveMetrics(7, signal), [])
  const metrics = useApiResource<LiveMetrics>('live-metrics', loadMetrics)
  const loadSeries = useCallback((signal: AbortSignal) => getLiveSeries(stationId!, lead, signal), [stationId, lead])
  const series = useApiResource<LiveSeries>(stationId === null ? null : `live-series:${stationId}:${lead}`, loadSeries)

  const m = metrics.data
  const o = m?.overall
  const enough = (o?.verified ?? 0) >= MIN_VERIFIED
  const signed = (v: number | null | undefined) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(0)}%`)

  return (
    <section aria-labelledby="live-perf-title" className="mt-8">
      <p className="eyebrow">Live performance</p>
      <h2 id="live-perf-title" className="mt-1 font-display text-[1.9rem] leading-tight font-medium text-ink">
        Live performance (last 7 days)
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-muted">
        Every live forecast is logged, then checked against the real reading once that hour arrives.
      </p>

      {metrics.loading ? (
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : metrics.error ? (
        <div role="alert" className="mt-5 rounded-2xl border border-danger/40 bg-danger/10 px-5 py-4 text-sm text-ink">
          Couldn&apos;t load live performance. {metrics.error}{' '}
          <button type="button" onClick={metrics.reload} className="cursor-pointer font-medium underline underline-offset-4">
            Try again
          </button>
        </div>
      ) : !enough ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line px-5 py-4 text-sm text-ink-muted">
          Collecting: {(o?.verified ?? 0).toLocaleString()} forecasts verified so far. Updates every hour.
        </p>
      ) : (
        o && (
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Live MAE" value={o.mae?.toFixed(0) ?? '—'} hint={o.persistence_mae != null ? `vs ${o.persistence_mae.toFixed(0)} for persistence` : undefined} />
            <Stat label="Skill vs persistence" value={signed(o.skill_pct)} hint="same hours, AQI at issue time" />
            <Stat label="Severe caught" value={pct(o.severe_hit_rate)} hint={`${o.severe_hits} hits · ${o.severe_misses} misses`} />
            <Stat label="False alarms" value={pct(o.false_alarm_rate)} hint={`${o.false_alarms} of ${o.severe_hits + o.false_alarms} warnings`} />
            <Stat label="P10–P90 coverage" value={pct(o.coverage)} hint={`${o.verified.toLocaleString()} hours verified · target 80%`} />
          </div>
        )
      )}

      {enough && m && m.by_horizon.length > 0 && (
        <p className="mt-3 text-xs text-ink-muted">
          MAE by lead time:{' '}
          {m.by_horizon.map((b, i) => (
            <span key={b.block}>
              {i > 0 && ' · '}
              {b.block} <span className="text-ink tabular-nums">{b.mae?.toFixed(0) ?? '—'}</span>
              {b.persistence_mae != null && <> (persistence {b.persistence_mae.toFixed(0)})</>}
            </span>
          ))}
          {m.window_start && m.window_end && <> · {formatDateTime(m.window_start)} – {formatDateTime(m.window_end)} IST</>}
        </p>
      )}

      <div className="mt-5">
        <Panel
          eyebrow={selected ? selected.station.name : 'Station'}
          title="Forecast made earlier vs what happened"
          aside={<SegmentedControl label="Lead time" options={LEADS} value={lead} onChange={setLead} />}
        >
          {stationId === null ? (
            <p className="text-sm text-ink-muted">Pick a station on the dashboard.</p>
          ) : series.loading ? (
            <Skeleton className="h-[280px] rounded-xl" />
          ) : series.error ? (
            <p className="text-sm text-danger">Couldn&apos;t load the series. {series.error}</p>
          ) : !series.data || series.data.points.length === 0 ? (
            <p className="text-sm text-ink-muted">
              No live forecasts logged for this station yet. They appear after the hourly live run (or the backfill).
            </p>
          ) : (
            <>
              <LiveSeriesChart points={series.data.points} lead={lead} />
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-0.5 w-5 bg-gold" />
                  Forecast issued {lead} h earlier (P50)
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-5 rounded-sm bg-gold/20" />
                  P10–P90
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-0.5 w-5 bg-ink" />
                  Actual
                </span>
                <span>
                  {series.data.verified} hours verified{series.data.mae != null && <> · MAE {series.data.mae.toFixed(0)}</>}
                </span>
              </div>
            </>
          )}
        </Panel>
      </div>
    </section>
  )
}

// --- Page ------------------------------------------------------------------------------

export default function TrustMeter() {
  const load = useCallback((signal: AbortSignal) => getModelMetrics(signal), [])
  const { data, error, loading, reload } = useApiResource<ModelMetrics>('model-metrics', load)
  const t = data?.test
  const coverage = data?.calibrated_test_coverage ?? t?.coverage_p10_p90 ?? null

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <p className="eyebrow">Forecast</p>
      <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">Trust meter</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
        How often the forecast is right: first on live data as it arrives, then on a past winter the model never saw.
      </p>

      <LivePerformance />

      <div className="mt-12 border-t border-line/60 pt-8">
        <p className="eyebrow">Backtest</p>
        <h2 className="mt-1 font-display text-[1.9rem] leading-tight font-medium text-ink">Backtest: unseen winter 2024–25</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-muted">
          Tested on Oct 2024–Feb 2025. The model never saw these months while it was being trained.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="mt-8 rounded-2xl border border-danger/40 bg-danger/10 px-5 py-4 text-sm">
          <p className="text-ink">Couldn't load the model metrics. {error}</p>
          <button type="button" onClick={reload} className="mt-2 cursor-pointer font-medium text-ink underline underline-offset-4">
            Try again
          </button>
        </div>
      ) : !data?.available || !t ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-sm text-ink-muted">
          Model metrics aren't available yet. They appear here once the model has been trained and evaluated.
        </div>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat
              label="Test MAE"
              value={t.mae != null ? t.mae.toFixed(0) : '—'}
              hint={t.persistence_mae != null ? `vs ${t.persistence_mae.toFixed(0)} for persistence` : undefined}
            />
            <Stat
              label="Skill vs persistence"
              value={t.skill_vs_persistence != null ? `${t.skill_vs_persistence > 0 ? '+' : ''}${t.skill_vs_persistence.toFixed(0)}%` : '—'}
              hint="lower error than 'same as now'"
            />
            <Stat label="Severe hit rate" value={pct(t.severe_hit_rate)} hint="Severe hours that were warned" />
            <Stat label="False alarm rate" value={pct(t.false_alarm_rate)} hint="warnings that weren't Severe" />
            <Stat
              label="P10–P90 coverage"
              value={pct(coverage)}
              hint={data.calibrated_test_coverage != null ? 'calibrated · target 80%' : 'target 80%'}
            />
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <Panel eyebrow="Error by horizon" title="MAE, model vs persistence">
                <HorizonChart metrics={data} />
              </Panel>
            </div>
            <div className="lg:col-span-3">
              <ReplayEpisode />
            </div>
          </div>

          <div className="mt-6">
            <Panel eyebrow="By station" title="Test results per station">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <caption className="sr-only">Test metrics per station, winter 2024–25</caption>
                  <thead className="text-[0.68rem] tracking-[0.16em] text-ink-muted uppercase">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Station</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">MAE</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Persistence</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Skill</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Severe hit</th>
                      <th scope="col" className="py-2 text-right font-medium">P10–P90*</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {(data.test_by_station ?? []).map((s) => (
                      <tr key={s.code} className="border-t border-line/50">
                        <td className="py-2.5 pr-4 text-ink">
                          {s.name}
                          {s.low_confidence && (
                            <span className="ml-2 rounded-full border border-line px-2 py-px text-[0.62rem] text-ink-muted">Low confidence</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-ink">{s.mae?.toFixed(1) ?? '—'}</td>
                        <td className="py-2.5 pr-4 text-right text-ink-muted">{s.persistence_mae?.toFixed(1) ?? '—'}</td>
                        <td className="py-2.5 pr-4 text-right text-ink">
                          {s.skill_vs_persistence != null ? `${s.skill_vs_persistence > 0 ? '+' : ''}${s.skill_vs_persistence.toFixed(0)}%` : '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-ink-muted">{pct(s.severe_hit_rate)}</td>
                        <td className="py-2.5 text-right text-ink-muted">{pct(s.coverage_p10_p90)}</td>
                      </tr>
                    ))}
                    {(data.train_only_stations ?? []).map((s) => (
                      <tr key={s.code} className="border-t border-line/50">
                        <td className="py-2.5 pr-4 text-ink">
                          {s.name}
                          <span className="ml-2 rounded-full border border-line px-2 py-px text-[0.62rem] text-ink-muted">Training only</span>
                        </td>
                        <td colSpan={5} className="py-2.5 text-right text-xs text-ink-muted">
                          Used for training; no 2024–25 data to test on.
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-ink-muted">
                *Per-station coverage is before calibration. Lodhi Road's sensor data is patchy and noisy, so treat its numbers with care.
              </p>
            </Panel>
          </div>

          <p className="mt-6 rounded-2xl border border-line/70 bg-canvas/30 px-5 py-4 text-sm leading-relaxed text-ink-muted">
            <span className="font-medium text-ink">An honest note:</span> the replay uses observed weather; live accuracy may be
            slightly lower. Numbers above are for the core stations unless a row says otherwise.
          </p>
        </>
      )}
    </main>
  )
}
