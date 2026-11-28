/** useStations — every monitoring station with its latest AQI. */
import { useCallback } from 'react'
import { getStations } from '../api/stations'
import { useApiResource } from './useApiResource'

export function useStations() {
  const load = useCallback((signal: AbortSignal) => getStations(signal), [])
  return useApiResource('stations', load)
}
