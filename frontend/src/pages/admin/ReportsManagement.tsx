/**
 * ReportsManagement (/app/admin/complaints, admins only) — review citizen complaints:
 * filter by status and type, open one to see the photo and map pin, then change its
 * status and leave a note the citizen will see. Also hosts the "Refresh live data" card.
 */
import { useCallback, useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Button from '../../components/common/Button'
import Skeleton from '../../components/common/Skeleton'
import Modal from '../../components/common/Modal'
import FormAlert from '../../components/auth/FormAlert'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import TypeIcon from '../../components/complaints/TypeIcon'
import StatusChip from '../../components/complaints/StatusChip'
import AuthedImage from '../../components/complaints/AuthedImage'
import LocationMap from '../../components/map/LocationMap'
import ConsoleHeader from '../../components/admin/ConsoleHeader'
import { getAdminComplaints, updateComplaint } from '../../api/complaints'
import { getApiErrorMessage } from '../../api/client'
import { useApiResource } from '../../hooks/useApiResource'
import type { AdminComplaint, ComplaintStatus, ComplaintType } from '../../types'
import { COMPLAINT_TYPES, NOTE_MAX, STATUS_LABEL, STATUSES, TYPE_LABEL } from '../../utils/complaints'
import { formatDateTime } from '../../utils/formatters'

type StatusFilter = ComplaintStatus | 'all'
type TypeFilter = ComplaintType | 'all'

const STATUS_FILTERS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
]

// --- Review dialog ---------------------------------------------------------

function ReviewPanel({ complaint, onSaved }: { complaint: AdminComplaint; onSaved: (c: AdminComplaint) => void }) {
  const noteId = useId()
  const [status, setStatus] = useState<ComplaintStatus>(complaint.status)
  const [note, setNote] = useState(complaint.admin_note ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const c = complaint
  const dirty = status !== c.status || note.trim() !== (c.admin_note ?? '')

  async function save() {
    setSaving(true)
    setError(null)
    try {
      onSaved(await updateComplaint(c.id, { status, admin_note: note.trim() || null }))
    } catch (err) {
      setError(getApiErrorMessage(err, "Couldn't save the change. Please try again."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <AuthedImage src={c.photo_url} alt={`Photo for complaint #${c.id}`} className="h-64 w-full rounded-xl border border-line" />
        <LocationMap position={{ lat: c.lat, lon: c.lon }} className="h-64" />
      </div>

      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="eyebrow">Type</dt>
          <dd className="mt-1 flex items-center gap-2 text-ink">
            <TypeIcon type={c.type} size={18} className="text-accent-soft" />
            {TYPE_LABEL[c.type]}
          </dd>
        </div>
        <div>
          <dt className="eyebrow">Reported by</dt>
          <dd className="mt-1 text-ink">
            {c.reporter.full_name} <span className="break-all text-ink-muted">· {c.reporter.email}</span>
          </dd>
        </div>
        <div>
          <dt className="eyebrow">Submitted</dt>
          <dd className="mt-1 text-ink">{formatDateTime(c.created_at)} IST</dd>
        </div>
        <div>
          <dt className="eyebrow">Location</dt>
          <dd className="mt-1 text-ink">
            {c.address ?? `${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}`}
            {c.nearest_station && <span className="text-ink-muted"> · near {c.nearest_station.name}</span>}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="eyebrow">Description</dt>
          <dd className="mt-1 leading-relaxed text-ink">{c.description}</dd>
        </div>
      </dl>

      <div className="space-y-4 border-t border-line/70 pt-5">
        {error && <FormAlert>{error}</FormAlert>}
        <div>
          <p className="mb-2 text-[0.78rem] font-medium tracking-wide text-ink-muted">Status</p>
          <SegmentedControl
            label="Status"
            options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
            value={status}
            onChange={setStatus}
          />
        </div>
        <div>
          <label htmlFor={noteId} className="mb-2 block text-[0.78rem] font-medium tracking-wide text-ink-muted">
            Note to the citizen (optional)
          </label>
          <textarea
            id={noteId}
            value={note}
            maxLength={NOTE_MAX}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Forwarded to the MCD sanitation team for Rohini zone."
            className="w-full resize-y rounded-xl border border-line bg-canvas/50 px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted/60 hover:border-accent/70 focus:border-accent-soft"
          />
          <p className="mt-1 text-right text-xs text-ink-muted tabular-nums">
            {note.length}/{NOTE_MAX}
          </p>
        </div>
        <div className="flex justify-end">
          <Button onClick={save} loading={saving} loadingText="Saving…" disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </div>
    </div>
  )
}

// --- Page ------------------------------------------------------------------

export default function ReportsManagement() {
  const typeSelectId = useId()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [selected, setSelected] = useState<AdminComplaint | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const load = useCallback(
    (signal: AbortSignal) =>
      getAdminComplaints(
        {
          status: statusFilter === 'all' ? undefined : statusFilter,
          type: typeFilter === 'all' ? undefined : typeFilter,
        },
        signal,
      ),
    [statusFilter, typeFilter],
  )
  const { data, error, loading, reload } = useApiResource(`admin-complaints:${statusFilter}:${typeFilter}`, load)
  const close = useCallback(() => setSelected(null), [])

  // ?id=<complaint> (from the map's complaint popup) opens that complaint once the list loads.
  const [params, setParams] = useSearchParams()
  const wantedId = Number(params.get('id')) || null
  useEffect(() => {
    if (!wantedId || !data) return
    const hit = data.find((c) => c.id === wantedId)
    if (hit) setSelected(hit)
    setParams({}, { replace: true })
  }, [wantedId, data, setParams])

  function handleSaved(updated: AdminComplaint) {
    setSelected(null)
    setFlash(`Complaint #${updated.id} is now ${STATUS_LABEL[updated.status].toLowerCase()}.`)
    reload()
  }

  return (
    <>
      <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <ConsoleHeader title="Manage complaints" />


        <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SegmentedControl label="Filter by status" options={STATUS_FILTERS} value={statusFilter} onChange={setStatusFilter} />
          <div className="flex items-center gap-3">
            <label htmlFor={typeSelectId} className="text-xs text-ink-muted">
              Type
            </label>
            <select
              id={typeSelectId}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="h-11 cursor-pointer rounded-xl border border-line bg-canvas/50 px-3 text-sm text-ink outline-none hover:border-accent/70 focus:border-accent-soft"
            >
              <option value="all">All types</option>
              {COMPLAINT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <Button variant="ghost" onClick={reload} disabled={loading} className="h-11! px-4!">
              Refresh
            </Button>
          </div>
        </div>

        {flash && (
          <div className="mt-5">
            <FormAlert tone="info">{flash}</FormAlert>
          </div>
        )}

        <div className="mt-6">
          {loading ? (
            <div aria-busy="true" aria-label="Loading complaints" className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : error ? (
            <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-6">
              <p className="font-medium text-ink">We couldn't load complaints.</p>
              <p className="mt-1 text-sm text-ink-muted">{error}</p>
              <Button variant="ghost" onClick={reload} className="mt-4 h-10! px-4!">
                Try again
              </Button>
            </div>
          ) : !data || data.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
              <p className="font-display text-2xl text-ink">No complaints</p>
              <p className="mt-2 text-sm text-ink-muted">Nothing matches these filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line/70 bg-base/40 shadow-soft">
              <table className="w-full min-w-[820px] text-left text-sm">
                <caption className="sr-only">Complaints, newest first</caption>
                <thead className="text-[0.68rem] tracking-[0.16em] text-ink-muted uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Photo</th>
                    <th scope="col" className="px-4 py-3 font-medium">Complaint</th>
                    <th scope="col" className="px-4 py-3 font-medium">Reporter</th>
                    <th scope="col" className="px-4 py-3 font-medium">Location</th>
                    <th scope="col" className="px-4 py-3 font-medium">Submitted</th>
                    <th scope="col" className="px-4 py-3 font-medium">Status</th>
                    <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((c) => (
                    <tr key={c.id} className="border-t border-line/50 align-top">
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => setSelected(c)} className="cursor-pointer overflow-hidden rounded-lg border border-line" aria-label={`Review complaint #${c.id}`}>
                          <AuthedImage src={c.photo_url} alt={`Photo for complaint #${c.id}`} className="h-14 w-14" />
                        </button>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="flex items-center gap-2 font-medium text-ink">
                          <TypeIcon type={c.type} size={16} className="text-accent-soft" />
                          {TYPE_LABEL[c.type]} <span className="font-normal text-ink-muted">#{c.id}</span>
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">{c.description}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-ink">{c.reporter.full_name}</p>
                        <p className="text-xs break-all text-ink-muted">{c.reporter.email}</p>
                      </td>
                      <td className="max-w-[14rem] px-4 py-3 text-xs text-ink-muted">
                        <p className="truncate text-ink">{c.address ?? `${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`}</p>
                        {c.nearest_station && <p>near {c.nearest_station.name}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-ink-muted">{formatDateTime(c.created_at)}</td>
                      <td className="px-4 py-3">
                        <StatusChip status={c.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" onClick={() => setSelected(c)} className="h-9! px-3! text-xs!">
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      <Modal open={selected !== null} onClose={close} title={selected ? `Complaint #${selected.id}` : ''} size="lg">
        {selected && <ReviewPanel key={selected.id} complaint={selected} onSaved={handleSaved} />}
      </Modal>
    </>
  )
}
