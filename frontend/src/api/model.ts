/** API: GET /model/metrics (headline accuracy of the forecast model). */
import { api } from './client'
import type { ModelMetrics } from '../types'

export async function getModelMetrics(signal?: AbortSignal): Promise<ModelMetrics> {
  const { data } = await api.get<ModelMetrics>('/model/metrics', { signal })
  return data
}
