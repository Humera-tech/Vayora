/** ActionCard — one recommended action: number, title, detail. */
interface ActionCardProps {
  index: number
  title: string
  detail: string
}

export default function ActionCard({ index, title, detail }: ActionCardProps) {
  return (
    <article className="rounded-2xl border border-line/70 bg-base/50 p-5 shadow-soft">
      <span className="font-display text-lg text-accent-soft tabular-nums">{String(index).padStart(2, '0')}</span>
      <h3 className="mt-2 text-[0.95rem] font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{detail}</p>
    </article>
  )
}
