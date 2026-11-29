/** NavIcon — thin line icons for the app shell (inherit the current text colour). */
const PATHS = {
  dashboard: ['M4 5h7v6H4z', 'M13 5h7v4h-7z', 'M13 11h7v8h-7z', 'M4 13h7v6H4z'],
  forecast: ['M3 17l5-5 4 3 7-8', 'M15 7h4v4'],
  report: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
  reports: ['M7 4h10v16H7z', 'M10 8h4M10 12h4M10 16h2'],
  sos: ['M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z', 'M12 8v5M12 16h.01'],
  admin: ['M12 3l8 4-8 4-8-4z', 'M4 12l8 4 8-4', 'M4 16.5l8 4 8-4'],
  map: ['M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z', 'M9 4v13.5M15 6.5V20'],
  bell: ['M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z', 'M10 20.5a2 2 0 0 0 4 0'],
  trust: ['M12 21a9 9 0 1 1 9-9', 'M12 12l4.5-3', 'M12 12h.01', 'M16 19l2 2 4-4'],
  collect: ['M12 13v8', 'M8.5 9.5a5 5 0 0 1 7 0', 'M5.5 6.5a9 9 0 0 1 13 0', 'M12 13.01V13'],
  model: ['M5 19V9M10 19V5M15 19v-7M20 19V8', 'M3 19h18'],
  act: ['M12 3v4M12 17v4M3 12h4M17 12h4', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  school: ['M3 9l9-5 9 5-9 5z', 'M7 11.5V16c0 1.5 2.5 3 5 3s5-1.5 5-3v-4.5', 'M21 9v6'],
  hospital: ['M5 21V5h14v16', 'M12 8v6M9 11h6', 'M3 21h18'],
  commuter: ['M6 17V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10z', 'M6 12h12', 'M8.5 20l1-3M15.5 20l-1-3'],
  menu: ['M4 7h16M4 12h16M4 17h16'],
  collapse: ['M15 6l-6 6 6 6'],
  expand: ['M9 6l6 6-6 6'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-3.5-3.5'],
  logout: ['M10 5H5v14h5', 'M14 8l4 4-4 4', 'M18 12H9'],
  close: ['M6 6l12 12M18 6L6 18'],
  exposure: ['M12 4v7', 'M12 11c-2 0-3 1.5-3.5 3l-1 4.5c-.3 1.4-2.5 1.2-2.5-.3V13c0-3 2-5 4-5', 'M12 11c2 0 3 1.5 3.5 3l1 4.5c.3 1.4 2.5 1.2 2.5-.3V13c0-3-2-5-4-5'],
  grap: ['M4 20h16', 'M6 20v-4h3v4', 'M10.5 20v-8h3v8', 'M15 20V7h3v13', 'M5 9l5-4 4 3 5-4'],
  hotspot: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z', 'M12 12.01V12'],
  plan: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3.5v4M16 3.5v4', 'M12 13v3.2l2.2 1.3'],
  route: ['M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16'],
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
