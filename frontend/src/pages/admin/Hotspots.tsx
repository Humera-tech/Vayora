/**
 * Hotspots (/app/admin/hotspots, admins only) — stations ranked by a risk score that
 * combines the 72 h forecast (peak, P(Severe), hours above 300) with open citizen
 * complaints within 3 km (GET /admin/hotspots), plus rule-based suggested actions.
 */
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { getHotspots, type Hotspot } from '../../api/municipal'
import ConsoleHeader from '../../components/admin/ConsoleHeader'
import AqiBadge from '../../components/common/AqiBadge'
import Skeleton from '../../components/common/Skeleton'
import { EmptyPanel, ErrorState } from '../../components/common/StatePanels'
import StatusChip from '../../components/complaints/StatusChip'
import TypeIcon from '../../components/complaints/TypeIcon'
import { useApiResource } from '../../hooks/useApiResource'
import type { ComplaintStatus, ComplaintType } from '../../types'
import { TYPE_LABEL } from '../../utils/complaints'
import { formatDateTime, formatDayTime, formatPercent } from '../../utils/formatters'
import { forecastPathFor } from '../../utils/selectedStation'

const LEVEL: Record<Hotspot['risk_level'], { label: string; cls: string }> = {
  high: { label: 'High risk', cls: 'border-danger/60 bg-danger/10 text-ink' },
  elevated: { label: 'Elevated', cls: 'border-gold/60 bg-gold/10 text-ink' },
  moderate: { label: 'Moderate', cls: 'border-line text-ink-muted' },
}

function RiskBadge({ h }: { h: Pick<Hotspot, 'risk_level' | 'risk_score'> }) {
  const l = LEVEL[h.risk_level]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${l.cls}`}>
      {l.label} <span className="tabular-nums">{Math.round(h.risk_score)}</span>
    </span>
  )
}

function HotspotCard({ h, radiusKm, days }: { h: Hotspot; radiusKm: number; days: number }) {
  const types = Object.entries(h.complaints.by_type) as [ComplaintType, number][]
  const statuses = Object.entries(h.complaints.by_status) as [ComplaintStatus, number][]
  return (
    <article className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-3xl leading-none text-ink-muted tabular-nums">#{h.rank}</span>
          <div>
            <h2 className="font-display text-[1.5rem] leading-tight font-medium text-ink">{h.name}</h2>
            <p className="text-xs text-ink-muted">Now {h.aqi_now ?? '—'}</p>
          </div>
        </div>
        <RiskBadge h={h} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
        <div className="rounded-xl border border-line/60 bg-canvas/30 p-2.5">
          <dt className="text-[0.68rem] text-ink-muted">72 h peak</dt>
          <dd className="mt-1">
            {h.peak_p50 != null ? <AqiBadge aqi={Math.round(h.peak_p50)} size="sm" /> : '—'}
            {h.peak_time && <span className="mt-0.5 block text-[0.68rem] text-ink-muted">{formatDayTime(h.peak_time)}</span>}
          </dd>
        </div>
        <div className="rounded-xl border border-line/60 bg-canvas/30 p-2.5">
          <dt className="text-[0.68rem] text-ink-muted">Max P(Severe)</dt>
          <dd className="mt-1 font-display text-xl text-ink tabular-nums">{formatPercent(h.max_prob_severe)}</dd>
        </div>
        <div className="rounded-xl border border-line/60 bg-canvas/30 p-2.5">
          <dt className="text-[0.68rem] text-ink-muted">Hours &gt; 300</dt>
          <dd className="mt-1 font-display text-xl text-ink tabular-nums">{h.hours_above_300}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <p className="text-xs text-ink-muted">
          Complaints within {radiusKm} km, last {days} days: <span className="text-ink">{h.complaints.total}</span>
          {h.complaints.total > 0 && <> ({h.complaints.open} open)</>}
        </p>
        {h.complaints.total > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {types.map(([t, n]) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-ink" title={TYPE_LABEL[t]}>
                <TypeIcon type={t} size={14} className="text-gold" />
                {TYPE_LABEL[t]} <span className="tabular-nums text-ink-muted">{n}</span>
              </span>
            ))}
            {statuses.map(([s, n]) => (
              <span key={s} className="inline-flex items-center gap-1">
                <StatusChip status={s} />
                <span className="text-xs text-ink-muted tabular-nums">{n}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4">
        <p className="eyebrow">Suggested actions</p>
        <ul className="mt-2 space-y-1.5 text-sm text-ink">
          {h.actions.map((a) => (
            <li key={a} className="flex gap-2">
              <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold" />
              {a}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <Link to={`/app/map?station=${h.station_id}`} className="text-ink underline-offset-4 hover:underline">
          Open on map →
        </Link>
        <Link to={forecastPathFor(h.station_id)} className="text-ink-muted underline-offset-4 hover:text-ink hover:underline">
          Forecast
        </Link>
        {h.complaints.total > 0 && (
          <Link to="/app/admin/complaints" className="text-ink-muted underline-offset-4 hover:text-ink hover:underline">
            Manage complaints
          </Link>
        )}
      </div>
    </article>
  )
}

export default function Hotspots() {
  const load = useCallback((signal: AbortSignal) => getHotspots(signal), [])
  const { data, error, loading, reload } = useApiResource('admin-hotspots', load)

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <ConsoleHeader title="Hotspot ranking">
        Where to act first: forecast risk at each station combined with what citizens are reporting nearby.
      </ConsoleHeader>

      <div className="mt-8">
        {error ? (
          <ErrorState title="We couldn't rank the hotspots." message={error} onRetry={reload} />
        ) : loading || !data ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-72 rounded-2xl" />
            ))}
          </div>
        ) : data.hotspots.length === 0 ? (
          <EmptyPanel title="No hotspots">No live station has a forecast to rank yet.</EmptyPanel>
        ) : (
          <div className="animate-fade-up space-y-4">
            <p className="text-xs text-ink-muted">
              Risk score 0–100 = 35% 72 h peak + 35% max P(Severe) + 15% hours above 300 + 15% open complaints nearby ·{' '}
              {data.mode === 'replay' ? 'replay of the forecast' : 'forecast'} issued {data.issued_at ? `${formatDateTime(data.issued_at)} IST` : '—'}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {data.hotspots.map((h) => (
                <HotspotCard key={h.station_id} h={h} radiusKm={data.radius_m / 1000} days={data.complaint_days} />
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
