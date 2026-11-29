/**
 * Alerts (/app/alerts) — active Very Poor / Severe alerts from the latest forecasts,
 * sorted by start time, with role-based actions. Uses the shell's alerts resource (the
 * same data as the top-bar bell). Times are relative to the issue time in a replay.
 */
import { useState } from 'react'
import AlertCard from '../../components/cards/AlertCard'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import Skeleton from '../../components/common/Skeleton'
import Button from '../../components/common/Button'
import { useAuth } from '../../hooks/useAuth'
import { useShell } from '../../hooks/useShell'
import { formatDateTime } from '../../utils/formatters'
import { ACTION_ROLES, toActionRole, type ActionRole } from '../../utils/recommendations'

export default function Alerts() {
  const { user } = useAuth()
  const { alerts } = useShell()
  const [role, setRole] = useState<ActionRole>(() => toActionRole(user?.role))
  const [now] = useState(() => Date.now())
  const data = alerts.data
  const replay = data?.mode === 'replay' && data.issued_at
  const reference = replay ? Date.parse(data.issued_at!) : now

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Early warnings</p>
          <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">Alerts</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Raised when P(Severe) ≥ 50% or P(Very Poor or worse) ≥ 60% in the next 72 hours.
            {replay && <> Replaying the forecast issued {formatDateTime(data.issued_at!)} IST.</>}
          </p>
        </div>
        <Button variant="ghost" onClick={alerts.reload} disabled={alerts.loading} className="h-10! shrink-0 px-4!">
          Refresh
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <span className="text-xs text-ink-muted">Advice for</span>
        <SegmentedControl label="Advice for" options={ACTION_ROLES.map((r) => ({ value: r.id, label: r.label }))} value={role} onChange={setRole} />
      </div>

      <div className="mt-6 space-y-4">
        {alerts.loading ? (
          <>
            <Skeleton className="h-52 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </>
        ) : alerts.error ? (
          <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-6">
            <p className="font-medium text-ink">We couldn't load alerts.</p>
            <p className="mt-1 text-sm text-ink-muted">{alerts.error}</p>
            <Button variant="ghost" onClick={alerts.reload} className="mt-4 h-10! px-4!">
              Try again
            </Button>
          </div>
        ) : !data || data.alerts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
            <p className="font-display text-2xl text-ink">No active alerts</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
              No Very Poor or Severe spells are likely at any station in the next 72 hours.
            </p>
          </div>
        ) : (
          data.alerts.map((a) => <AlertCard key={a.id} alert={a} reference={reference} role={role} />)
        )}
      </div>
    </main>
  )
}
