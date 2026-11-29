/**
 * Sidebar — grouped navigation, user card, notifications toggle, theme toggle and sign out.
 * Rail (desktop): ~260 px expanded or ~72 px icons-only, with tooltips when collapsed.
 * Drawer (mobile): always expanded; every navigation calls onNavigate so it can close.
 * Active item: thin gold bar on the left + soft surface highlight (admin items use a
 * sage accent so the console reads as a different area).
 */
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Logo from '../common/Logo'
import ThemeToggle from '../common/ThemeToggle'
import NotificationToggle from '../notifications/NotificationToggle'
import NavIcon from './NavIcon'
import { visibleGroups, type NavItem } from './navigation'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapsed?: () => void
  onNavigate?: () => void
  className?: string
}

function Tooltip({ text }: { text: string }) {
  return (
    <span
      role="tooltip"
      className={[
        'pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md',
        'border border-line bg-base px-2.5 py-1 text-xs text-ink opacity-0 shadow-soft transition-opacity',
        'group-hover:opacity-100 group-focus-visible:opacity-100',
      ].join(' ')}
    >
      {text}
    </span>
  )
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '')).toUpperCase() || '?'
}

function Item({ item, collapsed, admin, onNavigate }: { item: NavItem; collapsed: boolean; admin: boolean; onNavigate?: () => void }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        [
          'group relative flex h-10 items-center gap-3 rounded-lg text-sm transition-colors',
          collapsed ? 'justify-center px-0' : 'px-3',
          isActive ? 'bg-surface/45 font-medium text-ink' : 'text-ink-muted hover:bg-surface/20 hover:text-ink',
        ].join(' ')
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span aria-hidden="true" className={`absolute inset-y-2 left-0 w-0.5 rounded-full ${admin ? 'bg-success' : 'bg-gold'}`} />
          )}
          <NavIcon name={item.icon} className={isActive ? (admin ? 'text-success' : 'text-gold') : ''} />
          {!collapsed && <span className="truncate">{item.label}</span>}
          {collapsed && <Tooltip text={item.label} />}
        </>
      )}
    </NavLink>
  )
}

export default function Sidebar({ collapsed, onToggleCollapsed, onNavigate, className = '' }: SidebarProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'

  function handleLogout() {
    onNavigate?.()
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside
      aria-label="Sidebar"
      className={[
        'flex flex-col border-r border-line/70 bg-base/40 transition-[width] duration-300',
        collapsed ? 'w-[72px]' : 'w-[260px]',
        className,
      ].join(' ')}
    >
      {/* Brand + collapse toggle */}
      <div className={`flex h-16 shrink-0 items-center border-b border-line/60 ${collapsed ? 'justify-center' : 'justify-between px-4'}`}>
        {collapsed ? <Logo to="/app" compact size={36} /> : <Logo to="/app" size={36} />}
        {onToggleCollapsed && !collapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Collapse sidebar"
            aria-expanded="true"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-surface/30 hover:text-ink"
          >
            <NavIcon name="collapse" size={16} />
          </button>
        )}
      </div>
      {onToggleCollapsed && collapsed && (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Expand sidebar"
          aria-expanded="false"
          className="group relative mx-auto mt-3 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-surface/30 hover:text-ink"
        >
          <NavIcon name="expand" size={16} />
          <Tooltip text="Expand sidebar" />
        </button>
      )}

      {/* Navigation */}
      <nav aria-label="Main" className={`flex-1 px-3 py-4 ${collapsed ? '' : 'overflow-y-auto'}`}>
        {visibleGroups(isAdmin).map((group) => {
          const admin = group.id === 'admin'
          return (
            <div key={group.id} className="mb-5 last:mb-0">
              {collapsed ? (
                <div aria-hidden="true" className={`mx-auto mb-2 h-px w-6 ${admin ? 'bg-success/50' : 'bg-line'}`} />
              ) : (
                <p className={`mb-1.5 px-3 text-[0.62rem] font-medium tracking-[0.26em] uppercase ${admin ? 'text-success' : 'text-ink-muted'}`}>
                  {group.label}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <Item item={item} collapsed={collapsed} admin={admin} onNavigate={onNavigate} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      {/* User card + theme + sign out */}
      <div className="shrink-0 border-t border-line/60 p-3">
        {user && (
          <div className={`group relative flex items-center gap-3 rounded-xl ${collapsed ? 'justify-center py-1' : 'bg-canvas/30 p-2.5'}`}>
            <span
              aria-hidden={!collapsed}
              tabIndex={collapsed ? 0 : undefined}
              aria-label={collapsed ? `${user.full_name}, ${isAdmin ? 'admin' : 'citizen'}` : undefined}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface/50 text-xs font-semibold tracking-wide text-ink"
            >
              {initials(user.full_name)}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">{user.full_name}</span>
                <span
                  className={[
                    'mt-0.5 inline-block rounded-full border px-1.5 py-px text-[0.6rem] font-medium tracking-[0.14em] uppercase',
                    isAdmin ? 'border-success/50 text-success' : 'border-line text-ink-muted',
                  ].join(' ')}
                >
                  {isAdmin ? 'Admin' : 'Citizen'}
                </span>
              </span>
            )}
            {collapsed && <Tooltip text={user.full_name} />}
          </div>
        )}
        {!collapsed && <NotificationToggle />}
        <div className={`mt-3 flex items-center gap-2 ${collapsed ? 'flex-col' : ''}`}>
          <ThemeToggle className="h-9! w-9!" />
          {collapsed && <NotificationToggle collapsed />}
          <button
            type="button"
            onClick={handleLogout}
            aria-label={collapsed ? 'Sign out' : undefined}
            className={[
              'group relative inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-full border border-line text-sm text-ink-muted transition-colors hover:border-accent hover:text-ink',
              collapsed ? 'w-9' : 'flex-1 px-4',
            ].join(' ')}
          >
            <NavIcon name="logout" size={16} />
            {!collapsed && <span>Sign out</span>}
            {collapsed && <Tooltip text="Sign out" />}
          </button>
        </div>
      </div>
    </aside>
  )
}
