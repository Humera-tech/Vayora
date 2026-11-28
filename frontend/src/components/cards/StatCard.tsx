/** StatCard — metric tile: eyebrow label, large value, optional detail and colour accent. */
import type { ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: ReactNode
  detail?: ReactNode
  /** CSS colour for the thin accent bar along the top edge. */
  accent?: string | null
}

export default function StatCard({ label, value, detail, accent }: StatCardProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line/70 bg-base/50 p-5 shadow-soft sm:p-6">
      {accent && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5" style={{ backgroundColor: accent }} />}
      <p className="eyebrow">{label}</p>
      <div className="mt-3 font-display text-[2.4rem] leading-none font-medium text-ink tabular-nums">{value}</div>
      {detail && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-muted">{detail}</div>}
    </div>
  )
}
