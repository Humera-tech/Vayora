/**
 * useGeolocation — one-shot wrapper around navigator.geolocation.
 * request() resolves with the position, or rejects with a sentence to show the user.
 */
import { useCallback, useState } from 'react'

export interface Coords {
  lat: number
  lon: number
  accuracy: number
}

export type GeoStatus = 'idle' | 'locating' | 'success' | 'error'

function messageFor(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location access is blocked. Allow it in your browser settings, or pick a station from the list.'
    case err.POSITION_UNAVAILABLE:
      return "Your location isn't available right now. Pick a station from the list."
    case err.TIMEOUT:
      return 'Finding your location took too long. Please try again.'
    default:
      return "We couldn't get your location. Pick a station from the list."
  }
}

export function useGeolocation() {
  const [status, setStatus] = useState<GeoStatus>('idle')
  const [coords, setCoords] = useState<Coords | null>(null)
  const [error, setError] = useState<string | null>(null)

  const request = useCallback(
    () =>
      new Promise<Coords>((resolve, reject) => {
        if (!('geolocation' in navigator)) {
          const msg = "Your browser doesn't support location. Pick a station from the list."
          setStatus('error')
          setError(msg)
          reject(new Error(msg))
          return
        }
        setStatus('locating')
        setError(null)
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const c = { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy }
            setCoords(c)
            setStatus('success')
            resolve(c)
          },
          (err) => {
            const msg = messageFor(err)
            setStatus('error')
            setError(msg)
            reject(new Error(msg))
          },
          { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
        )
      }),
    [],
  )

  return { status, coords, error, request }
}
