/**
 * Exposure (/app/exposure) — "help users understand pollution exposure".
 * GET /exposure for the selected station + a routine profile: average AQI for the last
 * 24 h (hero), hours per category yesterday vs the next 24 h, the personal outdoor
 * exposure, change vs the day before, a rough cigarette equivalent from PM2.5, and
 * three practical tips.
 */
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { getExposure, type ExposureProfile } from '../../api/exposure'
import AqiBadge from '../../components/common/AqiBadge'
import Skeleton from '../../components/common/Skeleton'
import { EmptyPanel, ErrorState } from '../../components/common/StatePanels'
import CategoryBar from '../../components/exposure/CategoryBar'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import StationPicker from '../../components/forecast/StationPicker'
import NavIcon, { type NavIconName } from '../../components/layout/NavIcon'
import { useApiResource } from '../../hooks/useApiResource'
import { useAuth } from '../../hooks/useAuth'
import { useShell } from '../../hooks/useShell'
import { AQI_COLORS } from '../../utils/aqiColors'
import { isInactive } from '../../utils/dataStatus'
import { PROFILE_OPTIONS, readProfile, storeProfile } from '../../utils/exposureProfile'
import { formatDateTime, formatDayTime } from '../../utils/formatters'

const TIP_ICON: Record<string, NavIconName> = { best_time: 'plan', mask: 'sos', purifier: 'act', windows: 'dashboard' }

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft">
      <p className="eyebrow">{label}</p>
      <p className="mt-2 font-display text-[2.2rem] leading-none text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink-muted">{hint}</p>}
    </div>
  )
}

export default function Exposure() {
  const { user } = useAuth()
  const { overview, selected, selectStation } = useShell()
  const [profile, setProfileState] = useState<ExposureProfile>(() => readProfile(user?.role))
  const stations = (overview.data ?? []).map((o) => o.station)
  const stationId = selected?.station.id ?? null
  const station = stations.find((s) => s.id === stationId) ?? null

  function setProfile(p: ExposureProfile) {
    setProfileState(p)
    storeProfile(p)
  }

  const load = useCallback((signal: AbortSignal) => getExposure(stationId!, profile, signal), [stationId, profile])
  const { data, error, loading, reload } = useApiResource(stationId === null ? null : `exposure:${stationId}:${profile}`, load)
  const last = data?.last24
  const change = data?.change_vs_yesterday_pct ?? null

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <p className="eyebrow">My exposure</p>
      <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">Your air in the last 24 hours</h1>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full max-w-sm">
          {overview.loading ? <Skeleton className="h-12" /> : <StationPicker stations={stations} selectedId={stationId} onSelect={selectStation} />}
        </div>
        <SegmentedControl label="Your day" options={PROFILE_OPTIONS} value={profile} onChange={setProfile} />
      </div>

      <div className="mt-8">
        {stationId === null && !overview.loading ? (
          <EmptyPanel title="No station selected">Pick a station near where you spend your day.</EmptyPanel>
        ) : error ? (
          <ErrorState title="We couldn't load your exposure." message={error} onRetry={reload} />
        ) : loading || !data || !last ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading exposure">
            <Skeleton className="h-44 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
          </div>
        ) : last.hours_total === 0 ? (
          <EmptyPanel title="No recent data">There are no readings for {data.station.name} in the last 24 hours.</EmptyPanel>
        ) : (
          <div className="animate-fade-up space-y-6">
            {(data.inactive || (station && isInactive(station))) && (
              <p className="rounded-xl border border-line px-4 py-3 text-sm text-ink-muted">
                {data.station.name} has no recent data, so these numbers describe its last reported day.
              </p>
            )}

            {/* Hero */}
            <section className="grid gap-6 rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft sm:p-8 md:grid-cols-[auto_1fr] md:items-center">
              <div className="flex items-center gap-5">
                <span aria-hidden="true" className="h-20 w-1.5 rounded-full" style={{ backgroundColor: last.category ? AQI_COLORS[last.category] : 'var(--v-border)' }} />
                <div>
                  <p className="eyebrow">Average AQI · {data.station.name}</p>
                  <p className="mt-2 font-display text-[4.5rem] leading-none font-medium text-ink tabular-nums">{last.avg_aqi != null ? Math.round(last.avg_aqi) : '—'}</p>
                  {last.category && <AqiBadge category={last.category} className="mt-3" />}
                </div>
              </div>
              <div className="space-y-2 text-sm text-ink-muted md:pl-6">
                {data.dominant && (
                  <p className="text-[1.02rem] text-ink">
                    Mostly <span className="font-semibold">{data.dominant.category}</span> ({data.dominant.hours} of {last.hours_total} h).
                  </p>
                )}
                {change != null && (
                  <p>
                    {Math.abs(change) < 1 ? 'About the same as' : change > 0 ? `${Math.round(change)}% worse than` : `${Math.round(-change)}% better than`} the day
                    before{data.prev24_avg_aqi != null && <> (average {Math.round(data.prev24_avg_aqi)})</>}.
                  </p>
                )}
                <p>
                  Up to {formatDateTime(data.reference_time)} IST{data.mode === 'replay' ? ' · replay' : ''}.
                </p>
              </div>
            </section>

            {/* Stats */}
            <div className="grid gap-4 md:grid-cols-3">
              <Stat
                label={`Your outdoor exposure · ${data.profile_label}`}
                value={last.outdoor_exposure != null ? `${Math.round(last.outdoor_exposure)}` : '—'}
                hint={`AQI × ${data.outdoor_hours} outdoor hours a day (AQI-hours). Next 24 h: ${data.next24.outdoor_exposure != null ? Math.round(data.next24.outdoor_exposure) : '—'}.`}
              />
              <Stat
                label="Next 24 hours"
                value={data.next24.avg_aqi != null ? `${Math.round(data.next24.avg_aqi)}` : '—'}
                hint={
                  data.next24.peak_aqi != null && data.next24.peak_time
                    ? `Average forecast AQI · peak ~${Math.round(data.next24.peak_aqi)} ${formatDayTime(data.next24.peak_time)}`
                    : 'No forecast yet.'
                }
              />
              <Stat
                label="Cigarette equivalent"
                value={data.cigarettes ? `≈ ${data.cigarettes.value.toFixed(1)}` : '—'}
                hint={
                  data.cigarettes
                    ? `Rough estimate for awareness only: PM2.5 averaged ${data.cigarettes.pm25_mean} µg/m³ over ${data.cigarettes.hours} h (≈ 22 µg/m³ for a day ≈ 1 cigarette, Berkeley Earth).`
                    : 'Not shown: this station has no measured PM2.5 for the last 24 hours.'
                }
              />
            </div>

            {/* Hours by category */}
            <section className="space-y-5 rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft">
              <div>
                <p className="eyebrow">Hours by category</p>
                <h2 className="mt-1 font-display text-[1.55rem] leading-tight font-medium text-ink">Yesterday vs the next 24 hours</h2>
              </div>
              <CategoryBar label="Last 24 hours (measured)" hours={last.hours} total={last.hours_total} />
              <CategoryBar label="Next 24 hours (forecast)" hours={data.next24.hours} total={data.next24.hours_total} />
            </section>

            {/* Tips */}
            <section className="rounded-2xl border border-line/70 bg-base/40 p-6 shadow-soft">
              <p className="eyebrow">For you · {data.profile_label}</p>
              <ul className="mt-4 grid gap-4 md:grid-cols-3">
                {data.tips.map((t) => (
                  <li key={t.kind} className="flex gap-3 rounded-xl border border-line/60 bg-canvas/30 p-4 text-sm text-ink">
                    <span className="mt-0.5 shrink-0 text-gold">
                      <NavIcon name={TIP_ICON[t.kind] ?? 'act'} size={18} />
                    </span>
                    <span>
                      {t.text}
                      {t.link && (
                        <Link to={t.link} className="mt-1 block text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                          Open Plan your day →
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <p className="text-xs text-ink-muted">Estimates for awareness, not medical advice.</p>
          </div>
        )}
      </div>
    </main>
  )
}
