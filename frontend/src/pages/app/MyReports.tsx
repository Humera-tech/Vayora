/** MyReports (/app/report/mine) — the signed-in user's complaints with status and admin notes. */
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/common/Button'
import Skeleton from '../../components/common/Skeleton'
import Modal from '../../components/common/Modal'
import TypeIcon from '../../components/complaints/TypeIcon'
import StatusChip from '../../components/complaints/StatusChip'
import StatusTimeline from '../../components/complaints/StatusTimeline'
import AuthedImage from '../../components/complaints/AuthedImage'
import { getMyComplaints } from '../../api/complaints'
import { useApiResource } from '../../hooks/useApiResource'
import type { Complaint } from '../../types'
import { TYPE_LABEL } from '../../utils/complaints'
import { formatDateTime } from '../../utils/formatters'

function ReportCard({ complaint, onOpenPhoto }: { complaint: Complaint; onOpenPhoto: (c: Complaint) => void }) {
  const c = complaint
  const place = c.address ?? `${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`
  return (
    <article className="rounded-2xl border border-line/70 bg-base/50 p-4 shadow-soft sm:p-5">
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => onOpenPhoto(c)}
          className="shrink-0 cursor-pointer overflow-hidden rounded-xl border border-line"
          aria-label={`Open photo for report #${c.id}`}
        >
          <AuthedImage src={c.photo_url} alt={`Photo for report #${c.id}`} className="h-20 w-20 sm:h-24 sm:w-24" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <TypeIcon type={c.type} size={18} className="text-accent-soft" />
              {TYPE_LABEL[c.type]}
            </p>
            <StatusChip status={c.status} />
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            #{c.id} · {formatDateTime(c.created_at)} IST
          </p>
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink">{c.description}</p>
          <p className="mt-1.5 truncate text-xs text-ink-muted">
            {place}
            {c.nearest_station && <> · near {c.nearest_station.name}</>}
          </p>
        </div>
      </div>
      <div className="mt-4 border-t border-line/60 pt-4">
        <StatusTimeline complaint={c} />
      </div>
      {c.admin_note && (
        <div className="mt-4 rounded-xl border border-line/70 bg-canvas/40 px-4 py-3">
          <p className="eyebrow">Note from the team</p>
          <p className="mt-1 text-sm leading-relaxed text-ink">{c.admin_note}</p>
        </div>
      )}
    </article>
  )
}

export default function MyReports() {
  const load = useCallback((signal: AbortSignal) => getMyComplaints(signal), [])
  const { data, error, loading, reload } = useApiResource('my-complaints', load)
  const [photoOf, setPhotoOf] = useState<Complaint | null>(null)
  const closePhoto = useCallback(() => setPhotoOf(null), [])

  return (
    <>
      <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">My reports</p>
            <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">Track your reports</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={reload} disabled={loading} className="h-10! px-4!">
              Refresh
            </Button>
            <Link
              to="/app/report"
              className="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-medium text-canvas shadow-soft transition-colors hover:bg-ink/85"
            >
              New report
            </Link>
          </div>
        </div>

        <div className="mt-8 space-y-4">
          {loading ? (
            <div aria-busy="true" aria-label="Loading reports" className="space-y-4">
              <Skeleton className="h-52 rounded-2xl" />
              <Skeleton className="h-52 rounded-2xl" />
            </div>
          ) : error ? (
            <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-6">
              <p className="font-medium text-ink">We couldn't load your reports.</p>
              <p className="mt-1 text-sm text-ink-muted">{error}</p>
              <Button variant="ghost" onClick={reload} className="mt-4 h-10! px-4!">
                Try again
              </Button>
            </div>
          ) : data && data.length > 0 ? (
            data.map((c) => <ReportCard key={c.id} complaint={c} onOpenPhoto={setPhotoOf} />)
          ) : (
            <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
              <p className="font-display text-2xl text-ink">No reports yet</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
                Seen garbage burning, construction dust or a smoking chimney? Report it and follow what happens here.
              </p>
              <Link
                to="/app/report"
                className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-5 text-sm font-medium text-canvas shadow-soft hover:bg-ink/85"
              >
                Report pollution
              </Link>
            </div>
          )}
        </div>
      </main>

      <Modal open={photoOf !== null} onClose={closePhoto} title={photoOf ? `Report #${photoOf.id}` : ''} size="lg">
        {photoOf && (
          <AuthedImage src={photoOf.photo_url} alt={`Photo for report #${photoOf.id}`} className="max-h-[70dvh] w-full rounded-xl object-contain!" />
        )}
      </Modal>
    </>
  )
}
