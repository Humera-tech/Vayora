/**
 * useSubmitGuard — runs an async submit at most once at a time.
 * A ref blocks re-entry synchronously (before React re-renders the disabled
 * button), so fast double-clicks or Enter-mashing can't fire two requests.
 */
import { useCallback, useRef, useState } from 'react'

export function useSubmitGuard() {
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)

  const run = useCallback(async (task: () => Promise<void>) => {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    try {
      await task()
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }, [])

  return { submitting, run }
}
