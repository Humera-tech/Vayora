/**
 * Forecast (/app/forecast) — 72-hour AQI forecast for one station.
 * Station choice: the last one picked (localStorage) → the user's home station → the first.
 * "Use my location" picks the nearest station by straight-line distance.
 * Replay mode (a past forecast shown against what happened): "now" is the issue time,
 * the chart adds the Actual line, and the episode's forecast MAE is shown.
 */
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useStations } from '../../hooks/useStations'
import { HISTORY_HOURS, useForecast, type ForecastBundle } from '../../hooks/useForecast'
import { useGeolocation } from '../../hooks/useGeolocation'
import Logo from '../../components/common/Logo'
import ThemeToggle from '../../components/common/ThemeToggle'
import Button from '../../components/common/Button'
import Skeleton from '../../components/common/Skeleton'
import AqiBadge from '../../components/common/AqiBadge'
import StatCard from '../../components/cards/StatCard'
import ForecastChart, { type RangeHours } from '../../components/charts/ForecastChart'
import StationPicker from '../../components/forecast/StationPicker'
import RiskCallout from '../../components/forecast/RiskCallout'
import ForecastTable from '../../components/forecast/ForecastTable'
import RoleActions from '../../components/forecast/RoleActions'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import type { ForecastPoint, Reading, Station } from '../../types'
import { AQI_COLORS, getAqiCategory, getAqiColor } from '../../utils/aqiColors'
import { formatAgo, formatAqi, formatDateTime, formatDayTime, formatKm, formatTime } from '../../utils/formatters'
import { nearest } from '../../utils/geo'
import { toActionRole, type ActionRole } from '../../utils/recommendations'

const STORAGE_KEY = 'vayora-forecast-station'
const HOUR = 3_600_000
const STALE_AFTER_HOURS = 3

const RANGE_OPTIONS = [
  { value: 24, label: '24h' },
  { value: 48, label: '48h' },
  { value: 72, label: '72h' },
] as const satisfies readonly { value: RangeHours; label: string }[]

const VIEW_OPTIONS = [
  { value: 'chart', label: 'Chart' },
  { value: 'table', label: 'Table' },
] as const

type View = (typeof VIEW_OPTIONS)[number]['value']

function readStoredStation(): number | null {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEY))
    return Number.isInteger(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

function resolveStationId(stations: Station[], chosen: number | null, home: number | null): number | null {
  for (const id of [chosen, home]) {
    if (id !== null && stations.some((s) => s.id === id)) return id
  }
  return stations[0]?.id ?? null
}

// --- States ----------------------------------------------------------------

function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-6 sm:px-6">
      <p className="font-medium text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{message}</p>
      <Button variant="ghost" onClick={onRetry} className="mt-4 h-10! px-4!">
        Try again
      </Button>
    </div>
  )
}

function EmptyPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-display text-2xl text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">{children}</p>
    </div>
  )
}

function ForecastSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading forecast">
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-[148px] rounded-2xl" />
        <Skeleton className="h-[148px] rounded-2xl" />
        <Skeleton className="h-[148px] rounded-2xl" />
      </div>
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-[430px] rounded-2xl" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
    </div>
  )
}

/** Mean |P50 − actual| over the hours that have both. */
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

// --- Chart legend ------------------------------------------------------------

function Legend({ showActual }: { showActual: boolean }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-muted">
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-gold" />
        Forecast (P50)
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-5 rounded-sm bg-gold/25" />
        Likely range (P10–P90)
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-ink-muted/60" />
        Observed, last {HISTORY_HOURS} h
      </li>
      {showActual && (
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-px w-5 bg-ink" />
          Actual (after issue)
        </li>
      )}
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="w-5 border-t border-dashed border-ink-muted" />
        CPCB thresholds
      </li>
    </ul>
  )
}

// --- Loaded forecast -------------------------------------------------------

interface ForecastBodyProps {
  bundle: ForecastBundle
  now: number
  defaultRole: ActionRole
  range: RangeHours
  onRangeChange: (r: RangeHours) => void
  view: View
  onViewChange: (v: View) => void
}

function ForecastBody({ bundle, now, defaultRole, range, onRangeChange, view, onViewChange }: ForecastBodyProps) {
  const { forecast, history } = bundle
  const { summary, station, points, issued_at, mode, actuals } = forecast
  const isReplay = mode === 'replay'
  const episode = isReplay ? episodeMae(points, actuals) : null

  if (points.length === 0 && summary.current_aqi == null) {
    return (
      <EmptyPanel title="No recent data">
        There are no recent readings for {station.name}, so no forecast can be made. Please pick another station.
      </EmptyPanel>
    )
  }

  const cutoff = issued_at ? Date.parse(issued_at) + range * HOUR : 0
  const visible = points.filter((p) => Date.parse(p.target_ts) <= cutoff)
  const worst = summary.worst_category

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Current AQI"
          value={formatAqi(summary.current_aqi)}
          accent={summary.current_aqi != null ? getAqiColor(summary.current_aqi) : null}
          detail={
            <>
              <AqiBadge aqi={summary.current_aqi} showValue={false} size="sm" />
              {station.latest_ts && <span>at {formatTime(station.latest_ts)} IST</span>}
            </>
          }
        />
        <StatCard
          label="72-hour peak"
          value={formatAqi(summary.peak_aqi)}
          accent={summary.peak_aqi != null ? getAqiColor(summary.peak_aqi) : null}
          detail={
            summary.peak_aqi != null && summary.peak_time ? (
              <>
                <AqiBadge category={getAqiCategory(summary.peak_aqi)} size="sm" />
                <span>{formatDayTime(summary.peak_time)} IST</span>
              </>
            ) : (
              'No forecast yet'
            )
          }
        />
        <StatCard
          label="Worst category"
          value={<span className="text-[2rem]">{worst ?? '—'}</span>}
          accent={worst ? AQI_COLORS[worst] : null}
          detail={worst ? 'Highest level expected in the next 72 hours' : 'No forecast yet'}
        />
      </div>

      {points.length === 0 || !issued_at ? (
        <EmptyPanel title="No forecast yet">
          A forecast hasn't been issued for {station.name} yet. Please check back soon, or pick another station.
        </EmptyPanel>
      ) : (
        <>
          <RiskCallout risk={summary.risk_window} worstCategory={worst} />

          <section aria-labelledby="outlook-heading" className="rounded-2xl border border-line/70 bg-base/40 p-4 shadow-soft sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 id="outlook-heading" className="font-display text-[1.75rem] leading-tight font-medium text-ink">
                  Hourly outlook
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">AQI by hour, times in IST</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <SegmentedControl label="Forecast range" options={RANGE_OPTIONS} value={range} onChange={onRangeChange} />
                <SegmentedControl label="View" options={VIEW_OPTIONS} value={view} onChange={onViewChange} />
              </div>
            </div>
            <div className="mt-5">
              {view === 'chart' ? (
                <>
                  <ForecastChart
                    points={points}
                    history={history}
                    issuedAt={issued_at}
                    rangeHours={range}
                    now={now}
                    historyHours={HISTORY_HOURS}
                    actuals={actuals}
                    nowLabel={isReplay ? 'Issued' : 'Now'}
                  />
                  <Legend showActual={isReplay && actuals.length > 0} />
                </>
              ) : (
                <ForecastTable points={visible} />
              )}
            </div>
            {episode && (
              <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line/60 pt-4">
                <span className="eyebrow">Forecast MAE for this episode</span>
                <span className="font-display text-2xl text-ink tabular-nums">{Math.round(episode.mae)}</span>
                <span className="text-xs text-ink-muted">
                  AQI points, P50 vs actual over {episode.hours} h
                </span>
              </div>
            )}
          </section>

          {worst && <RoleActions category={worst} defaultRole={defaultRole} />}
        </>
      )}
    </div>
  )
}

// --- Page ------------------------------------------------------------------

export default function Forecast() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const stations = useStations()
  const geo = useGeolocation()
  const [chosenId, setChosenId] = useState<number | null>(readStoredStation)
  const [nearestNote, setNearestNote] = useState<string | null>(null)
  const [clockNow] = useState(() => Date.now())
  // Kept here so the chosen range and view survive switching stations.
  const [range, setRange] = useState<RangeHours>(72)
  const [view, setView] = useState<View>('chart')

  const list = stations.data ?? []
  const stationId = resolveStationId(list, chosenId, user?.home_station_id ?? null)
  const station = list.find((s) => s.id === stationId) ?? null
  const fc = useForecast(stationId)
  const issuedAt = fc.data?.forecast.issued_at ?? null
  const isReplay = fc.data?.forecast.mode === 'replay'
  // In a replay the forecast's issue time plays the role of "now".
  const now = isReplay && issuedAt ? Date.parse(issuedAt) : clockNow

  function selectStation(id: number) {
    setChosenId(id)
    setNearestNote(null)
    try {
      localStorage.setItem(STORAGE_KEY, String(id))
    } catch {
      /* storage unavailable: the choice just won't be remembered */
    }
  }

  async function handleUseLocation() {
    try {
      const pos = await geo.request()
      const hit = nearest(list, pos.lat, pos.lon)
      if (!hit) return
      selectStation(hit.item.id)
      setNearestNote(`Nearest station: ${hit.item.name}, ${formatKm(hit.km)} away.`)
    } catch {
      /* geo.error holds the message shown below the picker */
    }
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex items-center justify-between gap-4 border-b border-line/70 px-5 py-4 sm:px-10 sm:py-5">
        <div className="flex items-center gap-6">
          <Logo to="/app" />
          <nav aria-label="Main" className="hidden items-center gap-5 text-sm sm:flex">
            <Link to="/app" className="text-ink-muted transition-colors hover:text-ink">
              Overview
            </Link>
            <span aria-current="page" className="font-medium text-ink">
              Forecast
            </span>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button variant="ghost" onClick={handleLogout} className="h-10! px-4!">
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 sm:py-12">
        <Link to="/app" className="mb-6 inline-block text-sm text-ink-muted hover:text-ink sm:hidden">
          ← Overview
        </Link>

        {stations.loading ? (
          <div className="space-y-8">
            <div className="space-y-3">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-12 w-72 max-w-full" />
            </div>
            <ForecastSkeleton />
          </div>
        ) : stations.error ? (
          <ErrorState title="We couldn't load the stations." message={stations.error} onRetry={stations.reload} />
        ) : list.length === 0 ? (
          <EmptyPanel title="No stations yet">
            No monitoring stations are available yet. Please check back soon.
          </EmptyPanel>
        ) : (
          <div className="animate-fade-up space-y-8">
            <section className="relative z-20 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="eyebrow">72-hour forecast</p>
                <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">
                  {station?.name ?? 'Choose a station'}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-muted">
                  {station && <span>{station.agency} station</span>}
                  {issuedAt && isReplay && (
                    <span
                      className="inline-flex items-center gap-2 rounded-full border border-gold/50 bg-gold/10 px-3 py-1 text-xs text-ink"
                      title="A past forecast replayed against what actually happened"
                    >
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold" />
                      Replay · Forecast issued {formatDateTime(issuedAt)} IST
                    </span>
                  )}
                  {issuedAt && !isReplay && (
                    <span>
                      Issued {formatDateTime(issuedAt)} IST
                      {clockNow - Date.parse(issuedAt) > STALE_AFTER_HOURS * HOUR && (
                        <span className="text-danger"> ({formatAgo(issuedAt, clockNow)})</span>
                      )}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 lg:items-end">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <StationPicker stations={list} selectedId={stationId} onSelect={selectStation} />
                  <Button
                    variant="ghost"
                    onClick={handleUseLocation}
                    loading={geo.status === 'locating'}
                    loadingText="Locating…"
                    className="shrink-0"
                  >
                    <span className="inline-flex items-center gap-2">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="3.5" />
                        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                      </svg>
                      Use my location
                    </span>
                  </Button>
                </div>
                <div aria-live="polite" className="text-xs">
                  {geo.status === 'error' && geo.error ? (
                    <p className="text-danger">{geo.error}</p>
                  ) : (
                    nearestNote && <p className="text-ink-muted">{nearestNote}</p>
                  )}
                </div>
              </div>
            </section>

            {fc.loading ? (
              <ForecastSkeleton />
            ) : fc.error ? (
              <ErrorState title="We couldn't load this forecast." message={fc.error} onRetry={fc.reload} />
            ) : (
              fc.data && (
                <ForecastBody
                  bundle={fc.data}
                  now={now}
                  defaultRole={toActionRole(user?.role)}
                  range={range}
                  onRangeChange={setRange}
                  view={view}
                  onViewChange={setView}
                />
              )
            )}
          </div>
        )}
      </main>
    </div>
  )
}
