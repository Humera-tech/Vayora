/** API: citizen complaints (multipart create, mine, detail, photo) and admin review. */
import { api } from './client'
import type { AdminComplaint, Complaint, ComplaintStatus, ComplaintSummary, ComplaintType } from '../types'

export interface NewComplaint {
  type: ComplaintType
  description: string
  lat: number
  lon: number
  address?: string
  photo: File
}

export async function createComplaint(input: NewComplaint, onProgress?: (percent: number) => void): Promise<Complaint> {
  const form = new FormData()
  form.append('type', input.type)
  form.append('description', input.description)
  form.append('lat', String(input.lat))
  form.append('lon', String(input.lon))
  if (input.address) form.append('address', input.address)
  form.append('photo', input.photo)
  const { data } = await api.post<Complaint>('/complaints', form, {
    // Overrides the JSON default; the browser then adds the multipart boundary itself.
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
    },
  })
  return data
}

export async function getMyComplaints(signal?: AbortSignal): Promise<Complaint[]> {
  const { data } = await api.get<Complaint[]>('/complaints/mine', { signal })
  return data
}

/** The photo as a Blob (it needs the Bearer token, so a plain <img src> won't work). */
export async function getComplaintPhoto(photoUrl: string, signal?: AbortSignal): Promise<Blob> {
  const { data } = await api.get<Blob>(photoUrl, { responseType: 'blob', signal, timeout: 30_000 })
  return data
}

export interface AdminComplaintFilters {
  status?: ComplaintStatus
  type?: ComplaintType
}

export async function getAdminComplaints(filters: AdminComplaintFilters, signal?: AbortSignal): Promise<AdminComplaint[]> {
  const { data } = await api.get<AdminComplaint[]>('/admin/complaints', { params: filters, signal })
  return data
}

export async function updateComplaint(
  id: number,
  body: { status: ComplaintStatus; admin_note: string | null },
): Promise<AdminComplaint> {
  const { data } = await api.patch<AdminComplaint>(`/admin/complaints/${id}`, body)
  return data
}

export async function getComplaintSummary(signal?: AbortSignal): Promise<ComplaintSummary> {
  const { data } = await api.get<ComplaintSummary>('/admin/complaints/summary', { signal })
  return data
}
