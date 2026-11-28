/**
 * StatusTimeline — Received → In progress → Resolved / Rejected.
 * Only the current status is stored, so the date shown is the submission date for the
 * first step and the last update for the current step.
 */
import type { Complaint } from '../../types'
import { formatDateTime } from '../../utils/formatters'

export default function StatusTimeline({ complaint }: { complaint: Complaint }) {
  const { status, created_at, updated_at } = complaint
  const rejected = status === 'rejected'
  const current = status === 'received' ? 0 : status === 'in_progress' ? 1 : 2
  const steps = [
    { label: 'Received', date: created_at },
    { label: 'In progress', date: current === 1 ? updated_at : null },
    { label: rejected ? 'Rejected' : 'Resolved', date: current === 2 ? updated_at : null },
  ]

  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Status">
      {steps.map((step, i) => {
        const done = i <= current
        const isCurrent = i === current
        const tone = !done
          ? 'bg-line'
          : i === 2 && rejected
            ? 'bg-danger'
            : i === 2
              ? 'bg-success'
              : isCurrent
                ? 'bg-gold'
                : 'bg-accent-soft'
        return (
          <li key={step.label} aria-current={isCurrent ? 'step' : undefined} className="min-w-0">
            <span aria-hidden="true" className={`block h-1 rounded-full ${tone}`} />
            <span className={`mt-2 block truncate text-xs ${done ? 'font-medium text-ink' : 'text-ink-muted/70'}`}>
              {step.label}
            </span>
            {done && step.date && <span className="block text-[0.7rem] text-ink-muted">{formatDateTime(step.date)}</span>}
          </li>
        )
      })}
    </ol>
  )
}
