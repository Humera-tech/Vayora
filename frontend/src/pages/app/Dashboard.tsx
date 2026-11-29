/**
 * Dashboard (/app) — the "Air Briefing": greeting + one-line forecast summary, AQI dial
 * for the selected station, a 72-segment risk strip, a pulse tile per station, quick
 * actions, the user's latest reports, model trust metrics and (admins) a municipal console
 * snapshot. Every section loads, fails and empties independently.
 */
import { useCallback, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useShell } from '../../hooks/useShell'
import { useForecast } from '../../hooks/useForecast'
import { useApiResource } from '../../hooks/useApiResource'
import { getMyComplaints } from '../../api/complaints'
import { getModelMetrics } from '../../api/model'
import Skeleton from '../../components/common/Skeleton'
import AqiBadge from '../../components/common/AqiBadge'
import AqiDial from '../../components/dashboard/AqiDial'
import RiskStrip from '../../components/dashboard/RiskStrip'
import StationTile from '../../components/dashboard/StationTile'
import TypeIcon from '../../components/complaints/TypeIcon'
import StatusChip from '../../components/complaints/StatusChip'
import NavIcon from '../../components/layout/NavIcon'
import AlertCard from '../../components/cards/AlertCard'
import ExposureCard from '../../components/dashboard/ExposureCard'
import ConsoleSnapshot from '../../components/admin/ConsoleSnapshot'
import type { ModelMetrics } from '../../types'
import { getAqiCategory } from '../../utils/aqiColors'
import { briefingSentence, greeting } from '../../utils/briefing'
import { TYPE_LABEL } from '../../utils/complaints'
import { formatDateTime, formatDayTime, formatLongDate, formatPercent } from '../../utils/formatters'
import { forecastPathFor } from '../../utils/selectedStation'

// --- Small building blocks ---------------------------------------------------

function Card({ title, eyebrow, action, children, className = '' }: { title?: string; eyebrow?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft sm:p-6 ${className}`}>
      {(title || eyebrow || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2 className="mt-1 font-display text-[1.55rem] leading-tight font-medium text-ink">{title}</h2>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm">
      <span className="text-ink">{message}</span>
      <button type="button" onClick={onRetry} className="cursor-pointer text-sm font-medium text-ink underline underline-offset-4">
        Try again
      </button>
    </div>
  )
}

function SmallLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="shrink-0 text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline">
      {children}
    </Link>
  )
}

// --- Sections ----------------------------------------------------------------

function TrustCard() {
  const load = useCallback((signal: AbortSignal) => getModelMetrics(signal), [])
  const { data, error, loading, reload } = useApiResource<ModelMetrics>('model-metrics', load)
  const t = data?.test
  const coverage = data?.calibrated_test_coverage ?? t?.coverage_p10_p90 ?? null
  const stats: { label: string; value: string; hint: string }[] = t
    ? [
        { label: 'Test MAE', value: t.mae != null ? t.mae.toFixed(0) : '—', hint: 'AQI points, P50' },
        {
          label: 'Skill vs persistence',
          value: t.skill_vs_persistence != null ? `${t.skill_vs_persistence > 0 ? '+' : ''}${t.skill_vs_persistence.toFixed(0)}%` : '—',
          hint: 'lower error than "same as now"',
        },
        { label: 'Severe hit rate', value: t.severe_hit_rate != null ? formatPercent(t.severe_hit_rate) : '—', hint: 'Severe hours warned' },
        {
          label: 'P10–P90 coverage',
          value: coverage != null ? formatPercent(coverage) : '—',
          hint: data?.calibrated_test_coverage != null ? 'calibrated, target 80%' : 'target 80%',
        },
      ]
    : []

  return (
    <Card eyebrow="Model trust" title="How good is the forecast?">
      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : error ? (
        <InlineError message="Couldn't load the model metrics." onRetry={reload} />
      ) : !data?.available || !t ? (
        <p className="text-sm text-ink-muted">Model metrics aren't available yet. They appear here once the model has been trained and evaluated.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl border border-line/60 bg-canvas/30 p-3">
                <dt className="text-[0.7rem] text-ink-muted">{s.label}</dt>
                <dd className="mt-1 font-display text-2xl leading-none text-ink tabular-nums">{s.value}</dd>
                <dd className="mt-1 text-[0.68rem] text-ink-muted">{s.hint}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ink-muted">
            Tested on unseen winter 2024–25 (Oct–Feb){t.rows ? `, ${t.rows.toLocaleString('en-IN')} forecasts` : ''}.
          </p>
        </>
      )}
    </Card>
  )
}

function RecentActivity() {
  const load = useCallback((signal: AbortSignal) => getMyComplaints(signal), [])
  const { data, error, loading, reload } = useApiResource('my-complaints', load)
  const recent = (data ?? []).slice(0, 3)

  return (
    <Card eyebrow="Recent activity" title="Your latest reports" action={<SmallLink to="/app/report/mine">All reports</SmallLink>}>
      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : error ? (
        <InlineError message="Couldn't load your reports." onRetry={reload} />
      ) : recent.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center">
          <p className="text-sm text-ink">You haven't reported anything yet.</p>
          <Link to="/app/report" className="mt-2 inline-block text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
            Report pollution near you
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-line/50">
          {recent.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-accent-soft">
                <TypeIcon type={c.type} size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{TYPE_LABEL[c.type]}</span>
                <span className="block truncate text-xs text-ink-muted">
                  #{c.id} · {formatDateTime(c.created_at)}
                  {c.nearest_station ? ` · ${c.nearest_station.name}` : ''}
                </span>
              </span>
              <StatusChip status={c.status} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function QuickActions({ forecastTo }: { forecastTo: string }) {
  const base = 'flex items-center gap-3 rounded-2xl border px-4 py-4 text-sm transition-colors'
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Link to={forecastTo} className={`${base} border-line/70 bg-base/40 text-ink hover:border-accent`}>
        <NavIcon name="forecast" className="text-gold" />
        <span className="font-medium">72-hour forecast</span>
      </Link>
      <Link to="/app/plan" className={`${base} border-line/70 bg-base/40 text-ink hover:border-accent`}>
        <NavIcon name="plan" className="text-gold" />
        <span className="font-medium">Plan your day</span>
      </Link>
      <Link to="/app/route" className={`${base} border-line/70 bg-base/40 text-ink hover:border-accent`}>
        <NavIcon name="route" className="text-gold" />
        <span className="font-medium">Safer route</span>
      </Link>
      <Link to="/app/report" className={`${base} border-line/70 bg-base/40 text-ink hover:border-accent`}>
        <NavIcon name="report" className="text-gold" />
        <span className="font-medium">Report pollution</span>
      </Link>
      <Link to="/app/sos" className={`${base} border-sos/40 bg-sos/5 text-ink hover:border-sos`}>
        <NavIcon name="sos" className="text-sos" />
        <span className="font-medium">SOS &amp; contacts</span>
      </Link>
    </div>
  )
}

// --- Page ----------------------------------------------------------------------

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { overview, selected, selectStation, alerts } = useShell()
  const [now] = useState(() => Date.now())
  const stationId = selected?.station.id ?? null
  const fc = useForecast(stationId)
  const forecast = fc.data?.forecast
  const firstName = user?.full_name.split(' ')[0] ?? ''
  const forecastTo = stationId ? forecastPathFor(stationId) : '/app/forecast'

  function openStation(id: number) {
    selectStation(id)
    navigate(forecastPathFor(id))
  }

  const topAlerts = (alerts.data?.alerts ?? []).slice(0, 2)
  const alertRef = alerts.data?.mode === 'replay' && alerts.data.issued_at ? Date.parse(alerts.data.issued_at) : now

  const summary = forecast?.summary
  const peakCat = summary?.peak_aqi != null ? getAqiCategory(summary.peak_aqi) : null

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      {/* Hero */}
      <section className="animate-fade-up">
        <p className="eyebrow">{formatLongDate(now)} · IST</p>
        <h1 className="mt-3 font-display text-[2.6rem] leading-tight font-medium text-ink sm:text-[3.4rem]">
          {greeting(now)}, <span className="italic text-accent-soft">{firstName}</span>
        </h1>
        <div className="mt-3 max-w-3xl text-[1.02rem] leading-relaxed text-ink-muted" aria-live="polite">
          {fc.loading || overview.loading ? (
            <Skeleton className="h-6 w-full max-w-xl" />
          ) : forecast ? (
            <p>
              {briefingSentence(forecast)}
              {forecast.mode === 'replay' && forecast.issued_at && (
                <span className="text-sm"> (Replaying the forecast issued {formatDateTime(forecast.issued_at)} IST.)</span>
              )}
            </p>
          ) : (
            <p>Your air briefing will appear here once station data is available.</p>
          )}
        </div>
        {topAlerts.length > 0 && (
          <div className="mt-5 grid max-w-3xl gap-2 sm:grid-cols-2" aria-label="Top alerts">
            {topAlerts.map((a) => (
              <AlertCard key={a.id} alert={a} reference={alertRef} compact />
            ))}
          </div>
        )}
        {(alerts.data?.alerts.length ?? 0) > 2 && (
          <Link to="/app/alerts" className="mt-2 inline-block text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline">
            See all {alerts.data!.alerts.length} alerts
          </Link>
        )}
      </section>

      {/* Primary card + risk strip */}
      <div className="mt-8 grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5" eyebrow="Your station">
          {overview.loading ? (
            <Skeleton className="mx-auto h-56 w-56 rounded-full" />
          ) : overview.error ? (
            <InlineError message="Couldn't load stations." onRetry={overview.reload} />
          ) : !selected ? (
            <p className="text-sm text-ink-muted">No monitoring stations are available yet.</p>
          ) : (
            <>
              <label className="sr-only" htmlFor="dash-station">
                Station
              </label>
              <select
                id="dash-station"
                value={selected.station.id}
                onChange={(e) => selectStation(Number(e.target.value))}
                className="-mt-1 mb-4 h-10 w-full cursor-pointer rounded-xl border border-line bg-canvas/50 px-3 font-display text-xl text-ink outline-none hover:border-accent/70 focus:border-accent-soft"
              >
                {(overview.data ?? []).map((o) => (
                  <option key={o.station.id} value={o.station.id}>
                    {o.station.name}
                  </option>
                ))}
              </select>
              <AqiDial aqi={summary?.current_aqi ?? selected.station.latest_aqi} />
              <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-line/60 bg-canvas/30 p-3">
                  <dt className="text-[0.7rem] text-ink-muted">72h peak</dt>
                  {fc.loading ? (
                    <Skeleton className="mt-2 h-6" />
                  ) : summary?.peak_aqi != null && summary.peak_time ? (
                    <dd className="mt-1">
                      <span className="font-display text-2xl text-ink tabular-nums">{Math.round(summary.peak_aqi)}</span>
                      <span className="ml-2 text-xs text-ink-muted">{formatDayTime(summary.peak_time)}</span>
                      {peakCat && <AqiBadge category={peakCat} size="sm" className="mt-1.5" />}
                    </dd>
                  ) : (
                    <dd className="mt-1 text-ink-muted">No forecast</dd>
                  )}
                </div>
                <div className="rounded-xl border border-line/60 bg-canvas/30 p-3">
                  <dt className="text-[0.7rem] text-ink-muted">Risk window</dt>
                  {fc.loading ? (
                    <Skeleton className="mt-2 h-6" />
                  ) : summary?.risk_window ? (
                    <dd className="mt-1">
                      <span className="font-display text-2xl text-ink tabular-nums">{formatPercent(summary.risk_window.probability)}</span>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {summary.risk_window.category === 'Severe' ? 'Severe' : 'Very Poor+'} from {formatDayTime(summary.risk_window.start)}
                      </span>
                    </dd>
                  ) : (
                    <dd className="mt-1 text-ink-muted">None likely</dd>
                  )}
                </div>
              </dl>
              <Link
                to={forecastTo}
                className="mt-4 inline-block text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Open the full forecast →
              </Link>
            </>
          )}
        </Card>

        <div className="flex flex-col gap-5 lg:col-span-7">
          <Card eyebrow="Next 72 hours" title={selected ? `Risk strip · ${selected.station.name}` : 'Risk strip'}>
            {fc.loading || overview.loading ? (
              <Skeleton className="h-16" />
            ) : fc.error ? (
              <InlineError message="Couldn't load the forecast." onRetry={fc.reload} />
            ) : forecast && forecast.points.length > 0 ? (
              <RiskStrip points={forecast.points} risk={forecast.summary.risk_window} />
            ) : (
              <p className="text-sm text-ink-muted">No forecast for this station yet.</p>
            )}
          </Card>
          <ExposureCard stationId={stationId} />
          <QuickActions forecastTo={forecastTo} />
          <RecentActivity />
        </div>
      </div>

      {/* Station pulse grid */}
      <section aria-labelledby="pulse-heading" className="mt-10">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Station pulse</p>
            <h2 id="pulse-heading" className="mt-1 font-display text-[1.55rem] leading-tight font-medium text-ink">
              Across Delhi
            </h2>
          </div>
          <p className="hidden text-xs text-ink-muted sm:block">Last 24 h observed · next 24 h forecast</p>
        </div>
        {overview.loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 10 }, (_, i) => (
              <Skeleton key={i} className="h-32 rounded-2xl" />
            ))}
          </div>
        ) : overview.error ? (
          <InlineError message="Couldn't load the stations." onRetry={overview.reload} />
        ) : (overview.data ?? []).length === 0 ? (
          <p className="text-sm text-ink-muted">No monitoring stations yet.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(overview.data ?? []).map((o) => (
              <StationTile key={o.station.id} o={o} selected={o.station.id === stationId} onOpen={() => openStation(o.station.id)} />
            ))}
          </div>
        )}
      </section>

      {/* Trust + admin */}
      <div className="mt-10 grid gap-5 lg:grid-cols-2">
        <TrustCard />
        {user?.role === 'admin' && <ConsoleSnapshot />}
      </div>
    </main>
  )
}
