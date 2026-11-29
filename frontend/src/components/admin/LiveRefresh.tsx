/**
 * LiveRefresh — admin card: "Refresh live data" (OpenAQ + new forecast) with the status
 * of the last run. Polls every 3 s while a refresh is running, then reloads the shell
 * data so the top bar, alerts and dashboard pick up the new forecast.
 */
import { useCallback, useEffect, useState } from 'react'
import Button from '../common/Button'
import { getApiErrorMessage } from '../../api/client'
import { getRefreshStatus, startRefresh, type RefreshStatus } from '../../api/admin'
import { useShell } from '../../hooks/useShell'
import { formatDateTime } from '../../utils/formatters'

const POLL_MS = 3000

export default function LiveRefresh() {
  const shell = useShell()
  const [status, setStatus] = useState<RefreshStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const running = Boolean(status?.running)

  const poll = useCallback(async (signal?: AbortSignal) => {
    try {
      setStatus(await getRefreshStatus(signal))
      setError(null)
    } catch (err) {
      if (!signal?.aborted) setError(getApiErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    const c = new AbortController()
    void poll(c.signal)
    return () => c.abort()
  }, [poll])

  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => void poll(), POLL_MS)
    return () => window.clearInterval(t)
  }, [running, poll])

  // When a run finishes, refresh the shell's overview + alerts.
  const [wasRunning, setWasRunning] = useState(false)
  if (running !== wasRunning) {
    setWasRunning(running)
    if (wasRunning && !running) {
      shell.overview.reload()
      shell.alerts.reload()
    }
  }

  async function onRefresh() {
    setStarting(true)
    setError(null)
    try {
      setStatus(await startRefresh())
    } catch (err) {
      setError(getApiErrorMessage(err))
      void poll()
    } finally {
      setStarting(false)
    }
  }

  return (
    <section aria-labelledby="live-refresh-title" className="mt-8 rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="live-refresh-title" className="text-sm font-semibold text-ink">
            Live data
          </h2>
          <p className="mt-1 text-sm text-ink-muted" aria-live="polite">
            {running
              ? 'Fetching OpenAQ readings and issuing a new forecast… this takes about a minute.'
              : status?.last_message
                ? `${status.last_ok ? 'Last refresh: ' : 'Last refresh failed: '}${status.last_message}`
                : 'No refresh has run since the API started.'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {status?.scheduled
              ? `Automatic hourly refresh is on${status.next_run ? ` · next ${formatDateTime(status.next_run)} IST` : ''}.`
              : 'Automatic refresh is off (set LIVE_MODE=true in backend/.env).'}
          </p>
          {error && <p className="mt-1 text-xs text-danger">{error}</p>}
        </div>
        <Button variant="ghost" onClick={onRefresh} loading={starting || running} loadingText="Refreshing…" className="shrink-0">
          Refresh live data
        </Button>
      </div>
    </section>
  )
}
