/** ConsoleHeader — shared header for admin console pages: title, section tabs, "Refresh live data". */
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import LiveRefresh from './LiveRefresh'

const TABS = [
  { to: '/app/admin/complaints', label: 'Complaints' },
  { to: '/app/admin/grap', label: 'GRAP countdown' },
  { to: '/app/admin/hotspots', label: 'Hotspots' },
]

export default function ConsoleHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header>
      <p className="eyebrow">Admin console</p>
      <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">{title}</h1>
      {children && <div className="mt-2 max-w-2xl text-sm text-ink-muted">{children}</div>}
      <nav aria-label="Admin console sections" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              [
                'rounded-full border px-3.5 py-1.5 text-xs transition-colors',
                isActive ? 'border-accent-soft bg-base/60 text-ink' : 'border-line text-ink-muted hover:border-accent hover:text-ink',
              ].join(' ')
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <LiveRefresh />
    </header>
  )
}
