/** NavIcon — thin line icons for the app shell (inherit the current text colour). */
const PATHS = {
  dashboard: ['M4 5h7v6H4z', 'M13 5h7v4h-7z', 'M13 11h7v8h-7z', 'M4 13h7v6H4z'],
  forecast: ['M3 17l5-5 4 3 7-8', 'M15 7h4v4'],
  report: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
  reports: ['M7 4h10v16H7z', 'M10 8h4M10 12h4M10 16h2'],
  sos: ['M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z', 'M12 8v5M12 16h.01'],
  admin: ['M12 3l8 4-8 4-8-4z', 'M4 12l8 4 8-4', 'M4 16.5l8 4 8-4'],
  menu: ['M4 7h16M4 12h16M4 17h16'],
  collapse: ['M15 6l-6 6 6 6'],
  expand: ['M9 6l6 6-6 6'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-3.5-3.5'],
  logout: ['M10 5H5v14h5', 'M14 8l4 4-4 4', 'M18 12H9'],
  close: ['M6 6l12 12M18 6L6 18'],
} as const

export type NavIconName = keyof typeof PATHS

export default function NavIcon({ name, size = 18, className = '' }: { name: NavIconName; size?: number; className?: string }) {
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
      className={`shrink-0 ${className}`}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
