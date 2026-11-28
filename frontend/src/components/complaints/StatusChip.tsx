/** StatusChip — small pill for a complaint status. */
import type { ComplaintStatus } from '../../types'
import { STATUS_LABEL } from '../../utils/complaints'

const TONE: Record<ComplaintStatus, { chip: string; dot: string }> = {
  received: { chip: 'border-line bg-base/60 text-ink-muted', dot: 'bg-ink-muted' },
  in_progress: { chip: 'border-gold/50 bg-gold/10 text-ink', dot: 'bg-gold' },
  resolved: { chip: 'border-success/50 bg-success/10 text-ink', dot: 'bg-success' },
  rejected: { chip: 'border-danger/50 bg-danger/10 text-ink', dot: 'bg-danger' },
}

export default function StatusChip({ status, className = '' }: { status: ComplaintStatus; className?: string }) {
  const tone = TONE[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.chip} ${className}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {STATUS_LABEL[status]}
    </span>
  )
}
