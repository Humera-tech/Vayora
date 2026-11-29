/**
 * The exposure profile the user last picked (a per-browser convenience), defaulting from
 * their role: school → student, farmer → outdoor worker, everyone else → office worker.
 */
import type { ExposureProfile } from '../api/exposure'
import type { Role } from '../types'

const KEY = 'vayora-exposure-profile'
const VALID: readonly ExposureProfile[] = ['office', 'student', 'outdoor', 'sensitive']

export const PROFILE_OPTIONS: readonly { value: ExposureProfile; label: string }[] = [
  { value: 'office', label: 'Office worker' },
  { value: 'student', label: 'Student' },
  { value: 'outdoor', label: 'Outdoor worker' },
  { value: 'sensitive', label: 'Elderly / child' },
]

function fromRole(role: Role | undefined): ExposureProfile {
  if (role === 'school') return 'student'
  if (role === 'farmer') return 'outdoor'
  return 'office'
}

export function readProfile(role: Role | undefined): ExposureProfile {
  try {
    const v = localStorage.getItem(KEY)
    if (v && (VALID as readonly string[]).includes(v)) return v as ExposureProfile
  } catch {
    /* storage unavailable */
  }
  return fromRole(role)
}

export function storeProfile(p: ExposureProfile): void {
  try {
    localStorage.setItem(KEY, p)
  } catch {
    /* storage unavailable */
  }
}
