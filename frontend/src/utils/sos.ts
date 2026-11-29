/** SOS helpers: limits and phone checks (mirror app/schemas/sos.py), one-shot location. */

export const MAX_CONTACTS = 5
export const HOLD_MS = 3000
export const NOTE_MAX = 300
export const SOS_SENT_EVENT = 'vayora:sos-sent'
export const PHONE_HELP = 'Enter the number with its country code, e.g. +91 98765 43210.'

/** "+91 98765-43210" → "+919876543210", or null if it isn't a valid international number. */
export function normalizePhone(value: string): string | null {
  let v = value.trim().replace(/[\s\-().]/g, '')
  if (v.startsWith('00')) v = `+${v.slice(2)}`
  return /^\+[1-9]\d{7,14}$/.test(v) ? v : null
}

/** "+919876543210" → "+91 98765 43210" for display (Indian numbers), else unchanged. */
export function formatPhone(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164)
  return m ? `+91 ${m[1]} ${m[2]}` : e164
}

export interface SosPosition {
  coords: { lat: number; lon: number; accuracy: number } | null
  /** Why there is no location, in words for the user (null when coords exist). */
  reason: string | null
}

/** High-accuracy position with a 10 s timeout. Never rejects: no location is a valid outcome. */
export function getSosPosition(): Promise<SosPosition> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({ coords: null, reason: "This browser can't share your location, so the message says \"Location unavailable\"." })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          coords: { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy },
          reason: null,
        }),
      (err) =>
        resolve({
          coords: null,
          reason:
            err.code === err.PERMISSION_DENIED
              ? 'Location access was denied, so the message says "Location unavailable". You can tell your contacts where you are.'
              : 'Your location could not be found in time, so the message says "Location unavailable".',
        }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    )
  })
}
