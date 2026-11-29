/**
 * SosSheet — what the user sees after holding SOS: progress, then the ready message
 * with a WhatsApp and SMS button per contact and Copy message. Messages are sent from the
 * user's own phone; on desktops a hint says SMS needs a phone.
 */
import { useState } from 'react'
import Loader from '../common/Loader'
import { conditionLabels, useHealthProfile } from '../../utils/healthProfile'
import AqiBadge from '../common/AqiBadge'
import type { SosResult } from '../../types'

export type SosPhase = 'locating' | 'sending' | 'done' | 'error'

interface SosSheetProps {
  phase: SosPhase
  result: SosResult | null
  locationNote: string | null
  accuracy: number | null
  error: string | null
  onRetry: () => void
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    window.setTimeout(() => setState('idle'), 2500)
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line px-4 text-xs font-medium text-ink transition-colors hover:border-accent"
    >
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed: select the text' : 'Copy message'}</span>
    </button>
  )
}

/** Replace the single text/body query parameter of a share link with `message`. */
function withMessage(url: string, key: 'text' | 'body', message: string): string {
  const i = url.indexOf('?')
  return i < 0 ? url : `${url.slice(0, i)}?${key}=${encodeURIComponent(message)}`
}

/** Rough desktop check: no touch / a fine pointer, and no mobile user agent. */
function isDesktop(): boolean {
  if (typeof window === 'undefined') return false
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  return !mobileUa && !coarse
}

const SHARE_BTN =
  'inline-flex h-9 items-center justify-center rounded-full border px-3.5 text-xs font-medium transition-colors'

export default function SosSheet({ phase, result, locationNote, accuracy, error, onRetry }: SosSheetProps) {
  // Optional health note: added on this device only (to the preview, Copy and the
  // WhatsApp/SMS links), never sent to the Vayora server.
  const { conditions, includeInSos } = useHealthProfile()
  const healthNote = includeInSos && conditions.length ? `Health note: ${conditionLabels(conditions).join(', ')}` : null
  if (phase === 'locating' || phase === 'sending') {
    return (
      <div className="flex flex-col items-center py-8 text-center" aria-live="polite">
        <span className="text-sos">
          <Loader size={26} label={phase === 'locating' ? 'Getting your location' : 'Preparing your alert'} />
        </span>
        <p className="mt-4 font-medium text-ink">{phase === 'locating' ? 'Getting your location…' : 'Preparing your alert…'}</p>
        <p className="mt-1 text-xs text-ink-muted">This takes up to 10 seconds.</p>
      </div>
    )
  }

  if (phase === 'error' || !result) {
    return (
      <div role="alert" className="py-4">
        <p className="font-medium text-ink">The SOS couldn't be prepared.</p>
        <p className="mt-1 text-sm text-ink-muted">{error ?? 'Please try again.'}</p>
        <p className="mt-3 text-sm text-ink">If you're in immediate danger, call 112.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-10 cursor-pointer items-center rounded-full bg-sos px-5 text-sm font-medium text-white"
        >
          Try again
        </button>
      </div>
    )
  }

  const message = healthNote ? `${result.message}
${healthNote}` : result.message
  const contacts = result.whatsapp_links.map((w, i) => {
    const sms = result.sms_links[i]?.url
    return {
      name: w.name,
      whatsapp: healthNote ? withMessage(w.url, 'text', message) : w.url,
      sms: sms && healthNote ? withMessage(sms, 'body', message) : sms,
    }
  })

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-sos/40 bg-sos/10 px-4 py-3">
        <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sos" />
        <div className="text-sm">
          <p className="font-medium text-ink">Your SOS is ready. Send it to your contacts now.</p>
          <p className="mt-0.5 text-ink-muted">
            {result.location_included
              ? `Your location is included${accuracy != null ? ` (accurate to about ${Math.round(accuracy)} m)` : ''}.`
              : (locationNote ?? 'Your location is not included.')}
          </p>
        </div>
      </div>

      {result.nearest_station && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          Nearest station {result.nearest_station.name}
          {result.aqi != null && <AqiBadge aqi={result.aqi} size="sm" />}
        </p>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="eyebrow">Message</p>
          <CopyButton text={message} />
        </div>
        <p className="rounded-xl border border-line bg-canvas/40 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-ink select-all">
          {message}
        </p>
        {healthNote && (
          <p className="mt-1.5 text-[0.7rem] text-ink-muted">
            The health note is added on this device only. Turn it off in Safer route or Plan your day.
          </p>
        )}
      </div>

      <div>
        <p className="eyebrow mb-2">Send to</p>
        <ul className="divide-y divide-line/50 rounded-xl border border-line/70">
          {contacts.map((c) => (
            <li key={c.whatsapp} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span className="text-sm font-medium text-ink">{c.name}</span>
              <span className="flex gap-2">
                <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className={`${SHARE_BTN} border-sos/50 bg-sos text-white hover:bg-sos/90`}>
                  Send on WhatsApp
                </a>
                {c.sms && (
                  <a href={c.sms} className={`${SHARE_BTN} border-sos/50 text-ink hover:bg-sos/10`}>
                    Send SMS
                  </a>
                )}
              </span>
            </li>
          ))}
        </ul>
        {isDesktop() && <p className="mt-2 text-xs text-ink-muted">SMS works on phones; on a laptop use WhatsApp.</p>}
      </div>

      <p className="text-xs text-ink-muted">
        Messages are sent from your own phone or WhatsApp; Vayora doesn&apos;t send them for you. If you&apos;re in immediate danger, call <a href="tel:112" className="font-medium text-ink underline underline-offset-2">112</a>.
      </p>
    </div>
  )
}
