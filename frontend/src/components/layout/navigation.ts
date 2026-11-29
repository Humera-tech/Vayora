/** App shell navigation: groups for the sidebar, titles for the top bar, pages for Ctrl+K. */
import type { NavIconName } from './NavIcon'

export interface NavItem {
  to: string
  label: string
  icon: NavIconName
  /** Exact match only (so /app doesn't light up on every page). */
  end?: boolean
  keywords?: string
}

export interface NavGroup {
  id: string
  label: string
  items: NavItem[]
  adminOnly?: boolean
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      { to: '/app', label: 'Dashboard', icon: 'dashboard', end: true, keywords: 'home briefing' },
      { to: '/app/alerts', label: 'Alerts', icon: 'bell', keywords: 'warning severe very poor notification' },
      { to: '/app/exposure', label: 'My exposure', icon: 'exposure', keywords: 'breathe cigarettes pm2.5 health dose profile' },
    ],
  },
  {
    id: 'forecast',
    label: 'Forecast',
    items: [
      { to: '/app/forecast', label: '72-hour forecast', icon: 'forecast', keywords: 'aqi chart stations' },
      { to: '/app/map', label: 'Live AQI map', icon: 'map', keywords: 'surface interpolation delhi stations' },
      { to: '/app/plan', label: 'Plan your day', icon: 'plan', keywords: 'best time outdoor walk jog kids event schedule when' },
      { to: '/app/route', label: 'Safer route', icon: 'route', keywords: 'directions commute exposure cleanest path travel' },
      { to: '/app/trust', label: 'Trust meter', icon: 'trust', keywords: 'accuracy model metrics mae skill' },
    ],
  },
  {
    id: 'community',
    label: 'Community',
    items: [
      { to: '/app/report', label: 'Report pollution', icon: 'report', end: true, keywords: 'complaint photo burning dust' },
      { to: '/app/report/mine', label: 'My reports', icon: 'reports', keywords: 'complaints status track' },
    ],
  },
  {
    id: 'safety',
    label: 'Safety',
    items: [{ to: '/app/sos', label: 'SOS & contacts', icon: 'sos', keywords: 'emergency help' }],
  },
  {
    id: 'admin',
    label: 'Admin console',
    adminOnly: true,
    items: [
      { to: '/app/admin/complaints', label: 'Manage complaints', icon: 'admin', keywords: 'review moderate' },
      { to: '/app/admin/grap', label: 'GRAP countdown', icon: 'grap', keywords: 'stage caqm graded response action plan measures' },
      { to: '/app/admin/hotspots', label: 'Hotspots', icon: 'hotspot', keywords: 'ranking risk priority enforcement actions' },
    ],
  },
]

export function visibleGroups(isAdmin: boolean): NavGroup[] {
  return NAV_GROUPS.filter((g) => !g.adminOnly || isAdmin)
}

/** Section + title for the top bar's breadcrumb (exact match first, then longest prefix). */
export function routeMeta(pathname: string): { section: string; title: string } {
  let best: { section: string; title: string; len: number } | null = null
  for (const g of NAV_GROUPS) {
    for (const item of g.items) {
      if (pathname === item.to) return { section: g.label, title: item.label }
      if (!item.end && pathname.startsWith(`${item.to}/`) && (!best || item.to.length > best.len)) {
        best = { section: g.label, title: item.label, len: item.to.length }
      }
    }
  }
  return best ?? { section: 'Overview', title: 'Dashboard' }
}
