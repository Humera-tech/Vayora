/**
 * AppLayout — shell for every /app route: sidebar (collapsible rail on desktop, drawer
 * on mobile), top context bar, Ctrl/Cmd+K command palette, and the page via <Outlet />.
 *
 * It loads GET /stations/overview once and shares it (plus the selected station)
 * through ShellContext. The floating SOS button sits in the bottom-right corner; the
 * content area keeps bottom padding so it never covers page content. NotificationWatcher
 * announces new alerts / report updates; ToastHost shows them in-app when needed.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { getStationsOverview } from '../../api/stations'
import { getAlerts } from '../../api/alerts'
import { ShellContext, type ShellContextValue } from '../../context/shellContext'
import { useApiResource } from '../../hooks/useApiResource'
import { useAuth } from '../../hooks/useAuth'
import { resolveStation, useSelectedStationId, writeSelectedStation } from '../../utils/selectedStation'
import SosButton from '../SosButton'
import NotificationWatcher from '../notifications/NotificationWatcher'
import ToastHost from '../notifications/ToastHost'
import CommandPalette from './CommandPalette'
import NavIcon from './NavIcon'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

const COLLAPSED_KEY = 'vayora-sidebar-collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function MobileDrawer({ onClose }: { onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      opener?.focus?.()
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[1050] lg:hidden">
      <div aria-hidden="true" className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={onClose} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Navigation" className="animate-slide-in relative h-full w-fit bg-canvas">
        <Sidebar collapsed={false} onNavigate={onClose} className="h-full" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="absolute top-4 -right-12 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line bg-base text-ink-muted hover:text-ink"
        >
          <NavIcon name="close" size={16} />
        </button>
      </div>
    </div>
  )
}

export default function AppLayout() {
  const { user } = useAuth()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const loadOverview = useCallback((signal: AbortSignal) => getStationsOverview(signal), [])
  const overview = useApiResource('stations-overview', loadOverview)
  const loadAlerts = useCallback((signal: AbortSignal) => getAlerts(signal), [])
  const alerts = useApiResource('alerts', loadAlerts)
  const chosenId = useSelectedStationId()

  const selected = useMemo(() => {
    const list = overview.data ?? []
    const station = resolveStation(list.map((o) => o.station), chosenId, user?.home_station_id ?? null)
    return station ? (list.find((o) => o.station.id === station.id) ?? null) : null
  }, [overview.data, chosenId, user?.home_station_id])

  const openPalette = useCallback(() => setPaletteOpen(true), [])
  const closePalette = useCallback(() => setPaletteOpen(false), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  function toggleCollapsed() {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
    } catch {
      /* preference just won't persist */
    }
  }

  // Ctrl+K / Cmd+K toggles the command palette from anywhere in the app.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo<ShellContextValue>(
    () => ({ overview, selected, selectStation: writeSelectedStation, alerts, openPalette }),
    [overview, selected, alerts, openPalette],
  )

  return (
    <ShellContext.Provider value={value}>
      <a
        href="#app-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[1200] focus:rounded-lg focus:bg-base focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh bg-canvas">
        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          className="sticky top-0 hidden h-dvh shrink-0 lg:flex"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar onMenu={() => setDrawerOpen(true)} />
          {/* pb-28: room for the floating SOS button in the bottom-right corner */}
          <div id="app-content" tabIndex={-1} className="flex-1 pb-28 outline-none">
            <Outlet />
          </div>
        </div>
      </div>
      <SosButton />
      <NotificationWatcher />
      <ToastHost />
      {drawerOpen && <MobileDrawer onClose={closeDrawer} />}
      {paletteOpen && <CommandPalette onClose={closePalette} />}
    </ShellContext.Provider>
  )
}
