/** HealthIcon — simple line icons for precautions (mask, inhaler, pill, heart, ...). */
import type { PrecautionIcon } from '../../utils/healthPrecautions'

const PATHS: Record<PrecautionIcon, string[]> = {
  mask: ['M4 9.5c2.5-1 5.2-1.5 8-1.5s5.5.5 8 1.5v3c0 3.5-3.6 6-8 6s-8-2.5-8-6z', 'M4 10H2.5M20 10h1.5', 'M8 12.5h8M9 15h6'],
  inhaler: ['M9 3h5v6H9z', 'M8 9h7l1 9a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z', 'M16 13h4v3h-4'],
  pill: ['M10.5 20.5a4.95 4.95 0 0 1-7-7l6-6a4.95 4.95 0 0 1 7 7z', 'M7.5 10.5l6 6'],
  heart: ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', 'M7.5 12h2.5l1.5-2.5 2 4.5 1.5-2h1.5'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
  phone: ['M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M11 18h2'],
  water: ['M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'],
  car: ['M5 16h14v-4l-2-4H7l-2 4z', 'M5 12h14', 'M7.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z'],
  route: ['M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16'],
  pause: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M10 9v6M14 9v6'],
}

export default function HealthIcon({ name, size = 18, className = '' }: { name: PrecautionIcon; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
