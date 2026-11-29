/**
 * CategoryBar — one horizontal stacked bar: hours spent in each AQI category.
 * Segments use the CPCB colours; a text list below repeats the numbers (accessible,
 * and readable without relying on colour).
 */
import { AQI_BANDS, AQI_COLORS, type AqiCategory } from '../../utils/aqiColors'

export default function CategoryBar({ label, hours, total }: { label: string; hours: Record<AqiCategory, number>; total: number }) {
  const parts = AQI_BANDS.map((b) => ({ cat: b.category, h: hours[b.category] ?? 0 })).filter((p) => p.h > 0)
  const summary = parts.map((p) => `${p.cat} ${p.h} h`).join(', ')
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="text-xs text-ink-muted tabular-nums">{total} h</p>
      </div>
      {total === 0 ? (
        <p className="mt-2 text-xs text-ink-muted">No data for this period.</p>
      ) : (
        <>
          <div role="img" aria-label={`${label}: ${summary}`} className="mt-2 flex h-4 overflow-hidden rounded-full bg-line/40">
            {parts.map((p) => (
              <span
                key={p.cat}
                title={`${p.cat}: ${p.h} h`}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${(p.h / total) * 100}%`, backgroundColor: AQI_COLORS[p.cat] }}
              />
            ))}
          </div>
          <ul aria-hidden="true" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            {parts.map((p) => (
              <li key={p.cat} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: AQI_COLORS[p.cat] }} />
                {p.cat} <span className="text-ink tabular-nums">{p.h} h</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
