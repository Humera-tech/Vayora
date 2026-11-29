/** MapLegend — measured vs estimated, plus the CPCB AQI colour bands. */
import { AQI_BANDS } from '../../utils/aqiColors'

export default function MapLegend({ showSurface }: { showSurface: boolean }) {
  return (
    <div className="text-xs text-ink-muted">
      <ul className="space-y-1.5">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-canvas bg-ink-muted text-[0.5rem] font-bold text-canvas shadow">
            ·
          </span>
          Measured (stations)
        </li>
        <li className={`flex items-center gap-2 ${showSurface ? '' : 'opacity-50'}`}>
          <span aria-hidden="true" className="h-4 w-4 rounded-sm bg-gradient-to-br from-[#FFD700]/50 to-[#FF9900]/40 blur-[1px]" />
          Estimated (interpolated), fades beyond 5 km
        </li>
      </ul>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1">
        {AQI_BANDS.map((b) => (
          <li key={b.category} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: b.color }} />
            <span className="truncate">
              {b.category} <span className="tabular-nums opacity-80">{b.min}–{b.max}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
