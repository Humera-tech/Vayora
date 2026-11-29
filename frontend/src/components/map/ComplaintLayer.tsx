/**
 * ComplaintLayer — admin-only map layer: one marker per citizen complaint (type icon,
 * coloured by status). Clicking opens a popup with type, date, status and a link to the
 * management page (which opens that complaint).
 */
import { useCallback, useEffect, useMemo } from 'react'
import L from 'leaflet'
import { Marker, Popup } from 'react-leaflet'
import { Link } from 'react-router-dom'
import { getAdminComplaints } from '../../api/complaints'
import { useApiResource } from '../../hooks/useApiResource'
import type { ComplaintStatus, ComplaintType } from '../../types'
import { STATUS_LABEL, TYPE_LABEL } from '../../utils/complaints'
import { formatDateTime } from '../../utils/formatters'
import StatusChip from '../complaints/StatusChip'
import { TYPE_ICON_PATHS } from '../complaints/TypeIcon'

/** Status colours as CSS variables (theme-aware). */
const STATUS_VAR: Record<ComplaintStatus, string> = {
  received: 'var(--v-text-2)',
  in_progress: 'var(--v-gold)',
  resolved: 'var(--v-success)',
  rejected: 'var(--v-danger)',
}

const SIZE = 28

function icon(type: ComplaintType, status: ComplaintStatus): L.DivIcon {
  const paths = TYPE_ICON_PATHS[type].map((d) => `<path d="${d}"/>`).join('')
  return L.divIcon({
    className: 'complaint-pin-wrap',
    html: `<span class="complaint-pin" style="background:${STATUS_VAR[status]}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg></span>`,
    iconSize: [SIZE, SIZE],
    iconAnchor: [SIZE / 2, SIZE / 2],
    popupAnchor: [0, -SIZE / 2],
  })
}

export default function ComplaintLayer({ onCount }: { onCount?: (n: number | null) => void }) {
  const load = useCallback((signal: AbortSignal) => getAdminComplaints({}, signal), [])
  const { data } = useApiResource('map-admin-complaints', load)
  const icons = useMemo(() => new Map<string, L.DivIcon>(), [])

  useEffect(() => {
    onCount?.(data ? data.length : null)
  }, [data, onCount])

  if (!data) return null

  return (
    <>
      {data.map((c) => {
        const key = `${c.type}:${c.status}`
        if (!icons.has(key)) icons.set(key, icon(c.type, c.status))
        return (
          <Marker key={c.id} position={[c.lat, c.lon]} icon={icons.get(key)!} title={`${TYPE_LABEL[c.type]} · ${STATUS_LABEL[c.status]}`} zIndexOffset={-100}>
            <Popup>
              <div className="min-w-[180px] text-sm">
                <p className="font-semibold">{TYPE_LABEL[c.type]}</p>
                <p className="mt-0.5 text-xs opacity-75">#{c.id} · {formatDateTime(c.created_at)} IST</p>
                <div className="mt-2">
                  <StatusChip status={c.status} />
                </div>
                <Link to={`/app/admin/complaints?id=${c.id}`} className="mt-2 inline-block text-xs underline underline-offset-4">
                  Open in Manage complaints →
                </Link>
              </div>
            </Popup>
          </Marker>
        )
      })}
    </>
  )
}
