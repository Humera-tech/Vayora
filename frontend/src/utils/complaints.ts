/** Labels and limits for complaints (mirror app/models/complaint.py and the router). */
import type { ComplaintStatus, ComplaintType } from '../types'

export const DESCRIPTION_MIN = 10
export const DESCRIPTION_MAX = 500
export const ADDRESS_MAX = 200
export const NOTE_MAX = 500
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export const COMPLAINT_TYPES: readonly { id: ComplaintType; label: string; hint: string }[] = [
  { id: 'garbage_burning', label: 'Garbage burning', hint: 'Open burning of waste, leaves or plastic' },
  { id: 'construction_dust', label: 'Construction dust', hint: 'Uncovered sites, debris, road digging' },
  { id: 'industrial_emission', label: 'Industrial emission', hint: 'Factory chimneys, kilns, generators' },
  { id: 'vehicle_smoke', label: 'Vehicle smoke', hint: 'Visibly smoky trucks, buses or cars' },
  { id: 'other', label: 'Other', hint: 'Anything else polluting the air' },
]

export const TYPE_LABEL: Record<ComplaintType, string> = Object.fromEntries(
  COMPLAINT_TYPES.map((t) => [t.id, t.label]),
) as Record<ComplaintType, string>

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  received: 'Received',
  in_progress: 'In progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
}

export const STATUSES: readonly ComplaintStatus[] = ['received', 'in_progress', 'resolved', 'rejected']
