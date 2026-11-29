/**
 * useLandingData — GET /api/public/landing with a graceful fallback.
 * If the request fails, the frozen sample (a real replay snapshot) is used, so the page
 * never looks broken. Missing parts of a good response (e.g. no replay story in live
 * mode) are filled from the same sample and flagged, so the UI can label them honestly.
 */
import { useCallback, useMemo } from 'react'
import { getLanding, type LandingData } from '../../api/public'
import { useApiResource } from '../../hooks/useApiResource'
import { SAMPLE_LANDING } from './sampleData'

export interface LandingView {
  /** null while the first request is in flight. */
  data: LandingData | null
  /** Whole payload is the offline sample. */
  isSample: boolean
  /** The hero card's forecasts came from the sample. */
  featuredFromSample: boolean
}

export function useLandingData(): LandingView {
  const load = useCallback((signal: AbortSignal) => getLanding(signal), [])
  const { data, error, loading } = useApiResource('public-landing', load)

  return useMemo(() => {
    if (loading) return { data: null, isSample: false, featuredFromSample: false }
    if (error || !data) return { data: SAMPLE_LANDING, isSample: true, featuredFromSample: true }
    const featuredFromSample = data.featured.length === 0
    return {
      data: {
        ...data,
        stations: data.stations.length ? data.stations : SAMPLE_LANDING.stations,
        featured: featuredFromSample ? SAMPLE_LANDING.featured : data.featured,
        spread: data.spread ?? SAMPLE_LANDING.spread,
        story: data.story ?? SAMPLE_LANDING.story,
        metrics: data.metrics ?? SAMPLE_LANDING.metrics,
      },
      isSample: false,
      featuredFromSample,
    }
  }, [data, error, loading])
}
