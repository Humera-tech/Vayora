/**
 * NotificationWatcher — renders nothing; announces new things while the app is open.
 * - Alerts: whenever the shell's alerts load (re-polled every 5 min), each alert id not
 *   announced before is notified (at most 3 at once, then a summary).
 * - My reports: GET /complaints/mine every 2 min; a status change is notified. The first
 *   poll only records a baseline.
 * - Admins: GET /admin/grap every 5 min; notified when the highest forecast stage rises.
 * Everything is remembered in localStorage, so reloading the page doesn't repeat it.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAlerts } from '../../api/alerts'
import { getMyComplaints } from '../../api/complaints'
import { getGrap } from '../../api/municipal'
import { useAuth } from '../../hooks/useAuth'
import { useShell } from '../../hooks/useShell'
import type { AqiAlert, ComplaintStatus } from '../../types'
import { STATUS_LABEL, TYPE_LABEL } from '../../utils/complaints'
import { formatWindow } from '../../utils/formatters'
import { countdownText, stageLabel, STAGE_ORDER } from '../../utils/grap'
import { getState, notify, readJson, setNavigator, subscribe, writeJson } from '../../utils/notify'

const ALERT_POLL_MS = 5 * 60_000
const COMPLAINT_POLL_MS = 2 * 60_000
const GRAP_POLL_MS = 5 * 60_000
const SEEN_ALERTS_KEY = 'vayora-notified-alerts'
const COMPLAINT_STATUS_KEY = 'vayora-notified-complaints'
const GRAP_RANK_KEY = 'vayora-notified-grap-rank'
const MAX_SEEN = 400
const MAX_PER_BATCH = 3

function alertBody(a: AqiAlert): string {
  const category = a.category === 'Severe' ? 'Severe' : 'Very Poor or worse'
  return `${a.station.name}: ${Math.round(a.max_probability * 100)}% chance of ${category}, ${formatWindow(a.start, a.end)} IST. Peak AQI ${Math.round(a.peak_p50)}.`
}

export default function NotificationWatcher() {
  const { enabled } = useSyncExternalStore(subscribe, getState, getState)
  const { user } = useAuth()
  const { alerts } = useShell()
  const navigate = useNavigate()
  const userKey = user ? `:${user.id}` : ''

  // Clicks on notifications navigate inside the SPA.
  useEffect(() => {
    setNavigator((path) => navigate(path))
    return () => setNavigator(null)
  }, [navigate])

  // --- Alerts -----------------------------------------------------------------------------
  // The shell's first load is announced; then the watcher polls /alerts itself every 5 min
  // (reloading the shell's copy would blank the bell while it refetches).
  const announceAlerts = useRef<(list: AqiAlert[]) => void>(() => {})
  useEffect(() => {
    announceAlerts.current = (list: AqiAlert[]) => {
      if (!getState().enabled) return
      const seen = new Set(readJson<string[]>(SEEN_ALERTS_KEY + userKey, []))
      const fresh = list.filter((a) => !seen.has(a.id))
      if (fresh.length === 0) return
      fresh.slice(0, MAX_PER_BATCH).forEach((a) =>
        notify({
          title: `Vayora · ${a.category === 'Severe' ? 'Severe' : 'Very Poor'} air alert`,
          body: alertBody(a),
          path: '/app/alerts',
          tag: `alert-${a.id}`,
        }),
      )
      if (fresh.length > MAX_PER_BATCH) {
        notify({
          title: 'Vayora · More air alerts',
          body: `${fresh.length - MAX_PER_BATCH} more alerts. Open Alerts to see them all.`,
          path: '/app/alerts',
          tag: 'alert-more',
        })
      }
      fresh.forEach((a) => seen.add(a.id))
      writeJson(SEEN_ALERTS_KEY + userKey, [...seen].slice(-MAX_SEEN))
    }
  }, [userKey])

  useEffect(() => {
    if (enabled && alerts.data) announceAlerts.current(alerts.data.alerts)
  }, [alerts.data, enabled])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const t = window.setInterval(() => {
      getAlerts(controller.signal).then(
        (res) => announceAlerts.current(res.alerts),
        () => {},
      )
    }, ALERT_POLL_MS)
    return () => {
      controller.abort()
      window.clearInterval(t)
    }
  }, [enabled])

  // --- My reports ---------------------------------------------------------------------------
  useEffect(() => {
    if (!enabled || !user) return
    const key = COMPLAINT_STATUS_KEY + userKey
    let cancelled = false
    const controller = new AbortController()

    async function poll() {
      try {
        const mine = await getMyComplaints(controller.signal)
        if (cancelled) return
        const prev = readJson<Record<string, ComplaintStatus> | null>(key, null)
        const next: Record<string, ComplaintStatus> = {}
        for (const c of mine) {
          next[c.id] = c.status
          const before = prev?.[c.id]
          if (prev && before && before !== c.status) {
            const note = c.admin_note?.trim()
            notify({
              title: `Vayora · Report #${c.id} updated`,
              body: `Your report is now ${STATUS_LABEL[c.status].toLowerCase()}${note ? `: ${note}` : '.'} (${TYPE_LABEL[c.type]})`,
              path: '/app/report/mine',
              tag: `complaint-${c.id}-${c.status}`,
            })
          }
        }
        writeJson(key, next)
      } catch {
        /* offline or signed out: try again next time */
      }
    }

    void poll()
    const t = window.setInterval(() => void poll(), COMPLAINT_POLL_MS)
    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(t)
    }
  }, [enabled, user, userKey])

  // --- GRAP (admins) --------------------------------------------------------------------------
  const isAdmin = user?.role === 'admin'
  useEffect(() => {
    if (!enabled || !isAdmin) return
    let cancelled = false
    const controller = new AbortController()

    async function poll() {
      try {
        const g = await getGrap(controller.signal)
        if (cancelled) return
        const stages = [g.current.stage, ...g.hours.map((h) => h.stage)]
        const rank = Math.max(0, ...stages.map((s) => (s ? STAGE_ORDER.indexOf(s) + 1 : 0)))
        const prev = readJson<number | null>(GRAP_RANK_KEY, null)
        if (prev !== null && rank > prev) {
          const stage = STAGE_ORDER[rank - 1]
          const esc = g.escalations.find((e) => e.stage === stage)
          notify({
            title: `Vayora · GRAP ${stageLabel(stage)} forecast`,
            body: esc?.likely_at ? countdownText(esc) : `The city-wide forecast now reaches ${stageLabel(stage)} within 72 h.`,
            path: '/app/admin/grap',
            tag: `grap-${stage}`,
          })
        }
        writeJson(GRAP_RANK_KEY, rank)
      } catch {
        /* try again next time */
      }
    }

    void poll()
    const t = window.setInterval(() => void poll(), GRAP_POLL_MS)
    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(t)
    }
  }, [enabled, isAdmin])

  return null
}
