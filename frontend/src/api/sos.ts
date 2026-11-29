/** API: trusted contacts CRUD, POST /sos and GET /sos/history. */
import { api } from './client'
import type { SosHistoryItem, SosResult, TrustedContact } from '../types'

export interface ContactInput {
  name: string
  phone: string
  relation: string | null
}

export async function getContacts(signal?: AbortSignal): Promise<TrustedContact[]> {
  const { data } = await api.get<TrustedContact[]>('/contacts', { signal })
  return data
}

export async function createContact(input: ContactInput): Promise<TrustedContact> {
  const { data } = await api.post<TrustedContact>('/contacts', input)
  return data
}

export async function updateContact(id: number, input: Partial<ContactInput>): Promise<TrustedContact> {
  const { data } = await api.patch<TrustedContact>(`/contacts/${id}`, input)
  return data
}

export async function deleteContact(id: number): Promise<void> {
  await api.delete(`/contacts/${id}`)
}

export interface SosInput {
  lat?: number
  lon?: number
  accuracy_m?: number
  note?: string
}

export async function sendSos(input: SosInput): Promise<SosResult> {
  const { data } = await api.post<SosResult>('/sos', input, { timeout: 30_000 })
  return data
}

export async function getSosHistory(signal?: AbortSignal): Promise<SosHistoryItem[]> {
  const { data } = await api.get<SosHistoryItem[]>('/sos/history', { signal })
  return data
}
