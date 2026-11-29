/** TypeIcon — line icon for a complaint type (inherits the current text colour). */
import type { ComplaintType } from '../../types'

export const TYPE_ICON_PATHS: Record<ComplaintType, string[]> = {
  // flame
  garbage_burning: [
    'M12 3c.5 3-2.5 4.5-2.5 7.5A2.5 2.5 0 0 0 12 13c1.4 0 2.5-1.1 2.5-2.5 0-.6-.2-1.2-.5-1.7 2.2 1.2 4 3.6 4 6.2a6 6 0 0 1-12 0c0-4.5 4-7 6-12Z',
  ],
  // crane + dust
  construction_dust: ['M4 21h9', 'M7 21V5h8', 'M7 5l3 4', 'M15 5v4', 'M14 9h2v2h-2z', 'M17 17h.01M20 15h.01M19 19h.01'],
  // factory with chimney smoke
  industrial_emission: ['M3 21V11l5 3v-3l5 3V8h3v13Z', 'M3 21h18', 'M16 8V4', 'M18 4c1-1 2-1 3 0'],
  // car with exhaust
  vehicle_smoke: [
    'M5 16h11v-4l-2-4H7l-2 4Z',
    'M5 12h11',
    'M7.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM13.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
    'M18 15c1 0 1.5-.8 2.5-.8M18.5 12.5c.8 0 1.2-.6 2-.6',
  ],
  // haze lines
  other: ['M4 9h12a2.5 2.5 0 1 0-2.5-2.5', 'M4 13h15', 'M4 17h9a2.5 2.5 0 1 1-2.5 2.5'],
}

export default function TypeIcon({ type, size = 22, className = '' }: { type: ComplaintType; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {TYPE_ICON_PATHS[type].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
