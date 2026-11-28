/** useForecast — latest 72h forecast plus the last 24h of readings for one station. */
import { useCallback } from 'react'
import { getForecast, getForecastHistory } from '../api/forecast'
import type { ForecastResponse, Reading } from '../types'
import { useApiResource } from './useApiResource'

export interface ForecastBundle {
  forecast: ForecastResponse
  history: Reading[]
}

export const HISTORY_HOURS = 24

export function useForecast(stationId: number | null) {
  const load = useCallback(
    async (signal: AbortSignal): Promise<ForecastBundle> => {
      if (stationId === null) throw new Error('No station selected')
      const [forecast, history] = await Promise.all([
        getForecast(stationId, signal),
        getForecastHistory(stationId, HISTORY_HOURS, signal),
      ])
      return { forecast, history }
    },
    [stationId],
  )
  return useApiResource(stationId === null ? null : `forecast:${stationId}`, load)
}
