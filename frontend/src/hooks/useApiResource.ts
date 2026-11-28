/**
 * useApiResource — load data for a key, aborting stale requests.
 * Pass key = null to load nothing. `load` must be stable (wrap it in useCallback).
 * Loading is derived from "the result belongs to a different key", so switching keys
 * never shows the previous key's data.
 */
import { useCallback, useEffect, useState } from 'react'
import { getApiErrorMessage } from '../api/client'

interface Result<T> {
  key: string
  data?: T
  error?: string
}

export interface ApiResource<T> {
  data: T | undefined
  error: string | null
  loading: boolean
  reload: () => void
}

export function useApiResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): ApiResource<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T> | null>(null)
  const fullKey = key === null ? null : `${key}#${attempt}`

  useEffect(() => {
    if (fullKey === null) return
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => setResult({ key: fullKey, data }),
      (err: unknown) => {
        if (!controller.signal.aborted) setResult({ key: fullKey, error: getApiErrorMessage(err) })
      },
    )
    return () => controller.abort()
  }, [fullKey, load])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const current = result && result.key === fullKey ? result : null

  return {
    data: current?.data,
    error: current?.error ?? null,
    loading: fullKey !== null && current === null,
    reload,
  }
}
