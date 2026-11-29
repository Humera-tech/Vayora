/**
 * BeforeYouGo — health precautions card for a route (Safer route) or a time window
 * (Plan your day): risk line, tickable checklist (ticks not saved), an optional
 * "leave later" suggestion, the "Seek help immediately if…" box and a disclaimer.
 * Uses the device-only health profile; nothing here is sent to the server.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { AqiCategory } from '../../utils/aqiColors'
import { useHealthProfile } from '../../utils/healthProfile'
import { buildPrecautions, riskSummary, showWarningSigns, type TripMode } from '../../utils/healthPrecautions'
import HealthIcon from './HealthIcon'

interface BeforeYouGoProps {
  avgAqi: number
  maxAqi: number
  durationMin: number
  mode: TripMode
  /** Per-category amount of time (minutes or hours, see unit). */
  breakdown: Partial<Record<AqiCategory, number>>
  total: number
  unit: 'min' | 'h'
  where: string
  suggestion?: { text: string; actionLabel?: string; onApply?: () => void } | null
}

const TONE = {
  ok: 'border-success/50 bg-success/10',
  caution: 'border-gold/60 bg-gold/10',
  high: 'border-danger/50 bg-danger/10',
} as const

const SIGNS = [
  'Severe breathlessness',
  'Chest pain or tightness',
  'Wheezing not relieved by your reliever inhaler',
  'Dizziness or fainting',
  'Bluish lips',
]

export default function BeforeYouGo({ avgAqi, maxAqi, durationMin, mode, breakdown, total, unit, where, suggestion }: BeforeYouGoProps) {
  const { conditions } = useHealthProfile()
  const items = buildPrecautions({ avgAqi, maxAqi, durationMin, mode, conditions })
  const risk = riskSummary({ maxAqi, breakdown, total, unit, where, conditions })
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const listKey = items.map((i) => i.id).join('|')
  const [shownKey, setShownKey] = useState(listKey)
  if (shownKey !== listKey) {
    // A different trip or profile: start the checklist fresh.
    setShownKey(listKey)
    setTicked({})
  }

  return (
    <section aria-labelledby="before-you-go" className="space-y-4 rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft">
      <div>
        <p className="eyebrow">Health precautions</p>
        <h2 id="before-you-go" className="mt-1 font-display text-[1.45rem] leading-tight font-medium text-ink">
          Before you go
        </h2>
      </div>

      <p className={`rounded-xl border px-3 py-2 text-sm text-ink ${TONE[risk.tone]}`}>{risk.text}</p>

      <ul className="space-y-1.5">
        {items.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1 text-sm text-ink hover:bg-canvas/30">
              <input
                type="checkbox"
                checked={!!ticked[p.id]}
                onChange={(e) => setTicked((t) => ({ ...t, [p.id]: e.target.checked }))}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[var(--v-gold)]"
              />
              <HealthIcon name={p.icon} size={17} className="mt-px shrink-0 text-gold" />
              <span className={ticked[p.id] ? 'text-ink-muted line-through decoration-ink-muted/50' : ''}>{p.text}</span>
            </label>
          </li>
        ))}
      </ul>

      {suggestion && (
        <div className="rounded-xl border border-success/50 bg-success/5 px-3 py-2 text-sm text-ink">
          {suggestion.text}
          {suggestion.onApply && (
            <button type="button" onClick={suggestion.onApply} className="ml-2 cursor-pointer text-xs text-ink-muted underline underline-offset-4 hover:text-ink">
              {suggestion.actionLabel ?? 'Use this'}
            </button>
          )}
        </div>
      )}

      {showWarningSigns(conditions, maxAqi) && (
        <details className="group rounded-xl border border-sos/50 bg-sos/5 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-ink marker:text-sos">Seek help immediately if…</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink">
            {SIGNS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-muted">
            Stop, move to cleaner indoor air, use your prescribed reliever if you have one, and call 112 or go to the nearest hospital.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/app/sos" className="inline-flex h-9 items-center rounded-full bg-sos px-4 text-xs font-medium text-white hover:bg-sos/90">
              Open SOS
            </Link>
            <a href="tel:112" className="inline-flex h-9 items-center rounded-full border border-sos/60 px-4 text-xs font-medium text-ink hover:bg-sos/10">
              Call 112
            </a>
          </div>
        </details>
      )}

      <p className="text-[0.7rem] leading-relaxed text-ink-muted">
        General guidance for awareness, not medical advice. Follow your doctor&apos;s advice and your personal action plan.
      </p>
    </section>
  )
}
