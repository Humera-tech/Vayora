/**
 * SosButton — floating SOS in the shell's bottom-right corner on every /app page.
 *
 * Press and HOLD for 3 s (mouse, touch, or Space/Enter); a ring fills while holding and
 * releasing early cancels. Then: check there is a trusted contact (otherwise point to
 * /app/sos), get a high-accuracy location (10 s; continue without it if denied), call
 * POST /api/sos and show the SOS sheet with WhatsApp/SMS links.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import Modal from './common/Modal'
import SosSheet, { type SosPhase } from './sos/SosSheet'
import { getContacts, sendSos } from '../api/sos'
import { getApiErrorMessage } from '../api/client'
import type { SosResult } from '../types'
import { HOLD_MS, SOS_SENT_EVENT, getSosPosition } from '../utils/sos'

const SIZE = 64
const STROKE = 3
const R = (SIZE - STROKE) / 2
const C = 2 * Math.PI * R

export default function SosButton() {
  const hintId = useId()
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState<SosPhase | 'checking' | 'no-contacts' | null>(null)
  const [result, setResult] = useState<SosResult | null>(null)
  const [locationNote, setLocationNote] = useState<string | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const frame = useRef<number | null>(null)
  const startedAt = useRef<number | null>(null)
  const holding = progress > 0
  const busy = phase !== null && phase !== 'done' && phase !== 'error' && phase !== 'no-contacts'

  const stopTimer = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    startedAt.current = null
  }, [])

  useEffect(() => stopTimer, [stopTimer])

  const run = useCallback(async () => {
    setError(null)
    setResult(null)
    setPhase('checking')
    try {
      const contacts = await getContacts()
      if (contacts.length === 0) {
        setPhase('no-contacts')
        return
      }
      setPhase('locating')
      const pos = await getSosPosition()
      setLocationNote(pos.reason)
      setAccuracy(pos.coords?.accuracy ?? null)
      setPhase('sending')
      const res = await sendSos(pos.coords ? { lat: pos.coords.lat, lon: pos.coords.lon, accuracy_m: pos.coords.accuracy } : {})
      setResult(res)
      setPhase('done')
      window.dispatchEvent(new Event(SOS_SENT_EVENT))
    } catch (err) {
      setError(getApiErrorMessage(err, "We couldn't prepare your SOS. Please try again."))
      setPhase('error')
    }
  }, [])

  function begin() {
    if (busy || startedAt.current !== null) return
    startedAt.current = performance.now()
    const tick = (now: number) => {
      if (startedAt.current === null) return
      const p = Math.min(1, (now - startedAt.current) / HOLD_MS)
      setProgress(p)
      if (p >= 1) {
        stopTimer()
        setProgress(0)
        navigator.vibrate?.(120)
        void run()
        return
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  function cancel() {
    if (startedAt.current === null) return
    stopTimer()
    setProgress(0)
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    begin()
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault()
      begin()
    }
  }

  function onKeyUp(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      cancel()
    }
  }

  const close = useCallback(() => {
    if (busy) return // keep the sheet up while the alert is being prepared
    setPhase(null)
  }, [busy])

  const sheetOpen = phase === 'locating' || phase === 'sending' || phase === 'done' || phase === 'error'

  return (
    <>
      <div className="fixed right-5 bottom-5 z-[1040] flex items-center gap-3 sm:right-8 sm:bottom-8">
        <span
          id={hintId}
          aria-live="polite"
          className={[
            'rounded-full border border-line bg-base/95 px-3 py-1.5 text-xs text-ink shadow-soft transition-opacity duration-200',
            holding || phase === 'checking' ? 'opacity-100' : 'pointer-events-none opacity-0',
          ].join(' ')}
        >
          {phase === 'checking' ? 'Checking your contacts…' : holding ? 'Keep holding. Release to cancel.' : 'Hold for 3 seconds'}
        </span>
        <button
          type="button"
          aria-label="SOS. Press and hold for 3 seconds to alert your trusted contacts."
          aria-describedby={hintId}
          title="Hold for 3 seconds to send SOS"
          disabled={busy}
          onPointerDown={onPointerDown}
          onPointerUp={cancel}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onBlur={cancel}
          onContextMenu={(e) => e.preventDefault()}
          className={[
            'relative flex shrink-0 cursor-pointer touch-none items-center justify-center rounded-full select-none',
            'bg-sos text-white shadow-[0_10px_30px_-10px_var(--v-sos)] transition-transform duration-200',
            'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sos disabled:cursor-wait disabled:opacity-80',
            holding ? 'scale-95' : 'hover:scale-[1.03]',
          ].join(' ')}
          style={{ width: SIZE, height: SIZE }}
        >
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="absolute inset-0 -rotate-90">
            <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="white" strokeOpacity={0.22} strokeWidth={STROKE} />
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke="white"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${C * progress} ${C}`}
            />
          </svg>
          <span className="relative text-[0.8rem] font-semibold tracking-[0.18em]">SOS</span>
        </button>
      </div>

      <Modal open={phase === 'no-contacts'} onClose={() => setPhase(null)} title="Add a trusted contact first">
        <p className="text-sm leading-relaxed text-ink-muted">
          SOS sends your location and the nearby air quality to the people you trust. Add at least one contact so we know who
          to alert.
        </p>
        <p className="mt-3 text-sm text-ink">If you're in immediate danger, call 112.</p>
        <Link
          to="/app/sos"
          onClick={() => setPhase(null)}
          className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-5 text-sm font-medium text-canvas shadow-soft hover:bg-ink/85"
        >
          Add a trusted contact
        </Link>
      </Modal>

      <Modal open={sheetOpen} onClose={close} title={phase === 'done' ? 'SOS ready' : 'SOS'}>
        {sheetOpen && (
          <SosSheet
            phase={phase as SosPhase}
            result={result}
            locationNote={locationNote}
            accuracy={accuracy}
            error={error}
            onRetry={() => void run()}
          />
        )}
      </Modal>
    </>
  )
}
