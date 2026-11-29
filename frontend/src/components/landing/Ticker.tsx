/**
 * Thin auto-scrolling AQI ticker (station · AQI · category dot). Two copies of the row
 * loop seamlessly; pauses on hover/focus and when off-screen. Under reduced motion it
 * is a static row you can scroll sideways.
 */
import type { LandingStation } from '../../api/public'
import { AQI_COLORS } from '../../utils/aqiColors'

export default function Ticker({ stations, paused }: { stations: LandingStation[] | null; paused: boolean }) {
  const items = stations ?? []

  const row = (copy: number) =>
    items.map((s) => (
      <li key={`${copy}-${s.name}`} aria-hidden={copy === 1 || undefined} className="flex shrink-0 items-center gap-2.5 px-6">
        <span className="h-1.5 w-1.5 rounded-full ring-1 ring-ink/20" style={{ backgroundColor: AQI_COLORS[s.category] }} />
        <span className="text-[0.78rem] tracking-wide text-ink-muted">{s.name}</span>
        <span className="text-[0.78rem] font-semibold text-ink tabular-nums">{s.aqi}</span>
        <span className="sr-only">{s.category}</span>
      </li>
    ))

  return (
    <section
      aria-label="Current AQI at Delhi monitoring stations"
      className={`lp-ticker relative h-12 overflow-hidden border-t border-line/60 ${paused ? 'is-paused' : ''}`}
    >
      {items.length > 0 && (
        <ul tabIndex={0} className="lp-ticker-track flex h-full w-max items-center outline-none focus-visible:ring-1 focus-visible:ring-accent-soft">
          {row(0)}
          {row(1)}
        </ul>
      )}
    </section>
  )
}
