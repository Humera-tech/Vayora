/**
 * ConsoleSnapshot — admin dashboard card: GRAP stage now + next-stage countdown,
 * top 3 hotspots and the number of open complaints, each linking into the console.
 */
import { useCallback, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getComplaintSummary } from '../../api/complaints'
import { getGrap, getHotspots } from '../../api/municipal'
import { useApiResource } from '../../hooks/useApiResource'
import { countdownText, STAGE_COLORS, stageLabel } from '../../utils/grap'
import Skeleton from '../common/Skeleton'

function Block({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line/60 bg-canvas/30 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.7rem] text-ink-muted">{title}</p>
        <Link to={to} className="text-[0.7rem] text-ink-muted underline-offset-4 hover:text-ink hover:underline">
          Open
        </Link>
      </div>
      <div className="mt-2">{children}</div>
    </div>
  )
}

export default function ConsoleSnapshot() {
  const loadGrap = useCallback((s: AbortSignal) => getGrap(s), [])
  const loadHot = useCallback((s: AbortSignal) => getHotspots(s), [])
  const loadSum = useCallback((s: AbortSignal) => getComplaintSummary(s), [])
  const grap = useApiResource('admin-grap', loadGrap)
  const hot = useApiResource('admin-hotspots', loadHot)
  const sum = useApiResource('complaint-summary', loadSum)
  const stage = grap.data?.current.stage ?? null
  const open = sum.data ? sum.data.received + sum.data.in_progress : null

  return (
    <section className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft sm:p-6">
      <p className="eyebrow">Admin snapshot</p>
      <h2 className="mt-1 mb-4 font-display text-[1.55rem] leading-tight font-medium text-ink">Municipal console</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Block title="GRAP stage (estimate)" to="/app/admin/grap">
          {grap.loading ? (
            <Skeleton className="h-12" />
          ) : grap.error || !grap.data ? (
            <p className="text-sm text-ink-muted">Unavailable</p>
          ) : (
            <>
              <p className="flex items-center gap-2 font-display text-2xl text-ink">
                <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: stage ? STAGE_COLORS[stage] : 'var(--v-surface)' }} />
                {stageLabel(stage)}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {grap.data.next ? countdownText(grap.data.next) : 'No escalation likely in 72 h'}
              </p>
            </>
          )}
        </Block>
        <Block title="Open complaints" to="/app/admin/complaints">
          {sum.loading ? (
            <Skeleton className="h-12" />
          ) : open == null ? (
            <p className="text-sm text-ink-muted">Unavailable</p>
          ) : (
            <>
              <p className="font-display text-3xl leading-none text-ink tabular-nums">{open}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {sum.data!.received} received · {sum.data!.in_progress} in progress
              </p>
            </>
          )}
        </Block>
        <div className="sm:col-span-2">
          <Block title="Top hotspots" to="/app/admin/hotspots">
            {hot.loading ? (
              <Skeleton className="h-16" />
            ) : hot.error || !hot.data || hot.data.hotspots.length === 0 ? (
              <p className="text-sm text-ink-muted">No hotspots to rank yet.</p>
            ) : (
              <ol className="space-y-1.5 text-sm">
                {hot.data.hotspots.slice(0, 3).map((h) => (
                  <li key={h.station_id} className="flex items-center justify-between gap-3">
                    <span className="text-ink">
                      <span className="mr-2 text-ink-muted tabular-nums">#{h.rank}</span>
                      {h.name}
                    </span>
                    <span className="text-xs text-ink-muted tabular-nums">
                      risk {Math.round(h.risk_score)} · peak {h.peak_p50 != null ? Math.round(h.peak_p50) : '—'}
                      {h.complaints.open > 0 && <> · {h.complaints.open} open</>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Block>
        </div>
      </div>
    </section>
  )
}
