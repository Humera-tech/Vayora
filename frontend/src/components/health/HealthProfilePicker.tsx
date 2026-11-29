/**
 * HealthProfilePicker — "Travelling with a health condition?" multi-select chips.
 * Saved only in this browser (utils/healthProfile); never sent to the server.
 */
import { CONDITIONS, useHealthProfile } from '../../utils/healthProfile'

const CHIP = 'cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors'

export default function HealthProfilePicker({ question = 'Travelling with a health condition?' }: { question?: string }) {
  const { conditions, toggle, clear, includeInSos, setIncludeInSos } = useHealthProfile()
  const none = conditions.length === 0

  return (
    <fieldset className="rounded-2xl border border-line/70 bg-base/40 p-4">
      <legend className="sr-only">{question}</legend>
      <p className="text-sm font-medium text-ink" aria-hidden="true">
        {question} <span className="font-normal text-ink-muted">(optional)</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {CONDITIONS.map((c) => {
          const on = conditions.includes(c.id)
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(c.id)}
              className={`${CHIP} ${on ? 'border-gold/70 bg-gold/15 text-ink' : 'border-line text-ink-muted hover:border-accent hover:text-ink'}`}
            >
              {c.label}
            </button>
          )
        })}
        <button
          type="button"
          aria-pressed={none}
          onClick={clear}
          className={`${CHIP} ${none ? 'border-accent-soft bg-base/60 text-ink' : 'border-line text-ink-muted hover:border-accent hover:text-ink'}`}
        >
          None
        </button>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-1.5 text-[0.7rem] text-ink-muted">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M6 11V8a6 6 0 0 1 12 0v3" />
            <path d="M5 11h14v10H5z" />
          </svg>
          Saved only on this device.
        </p>
        {!none && (
          <label className="flex cursor-pointer items-center gap-2 text-[0.72rem] text-ink-muted">
            <input
              type="checkbox"
              checked={includeInSos}
              onChange={(e) => setIncludeInSos(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--v-gold)]"
            />
            Include my health condition in SOS messages
          </label>
        )}
      </div>
    </fieldset>
  )
}
