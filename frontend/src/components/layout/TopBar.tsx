/**
 * TopBar — context bar above every app page: hamburger (mobile), breadcrumb, data badge
 * (Replay · issued … / Live · updated HH:MM IST / No recent data), "Live air pulse" chip for the selected station, and the Ctrl+K search button.
 */
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useShell } from '../../hooks/useShell'
import { AQI_COLORS } from '../../utils/aqiColors'
import { formatDateTime } from '../../utils/formatters'
import { isInactive, liveLabel } from '../../utils/dataStatus'
import { forecastPathFor } from '../../utils/selectedStation'
import NavIcon from './NavIcon'
import { routeMeta } from './navigation'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function AirPulseChip() {
  const { overview, selected } = useShell()
  const navigate = useNavigate()

  if (overview.loading) {
    return <span aria-hidden="true" className="h-9 w-36 animate-pulse rounded-full bg-surface/40" />
  }
  if (!selected) return null
  const { station } = selected
  // Stale / no-data stations show no value (their last reading is too old to trust).
  const inactive = isInactive(station)
  const aqi = inactive ? null : station.latest_aqi
  const color = !inactive && station.category ? AQI_COLORS[station.category] : null

  return (
    <button
      type="button"
      onClick={() => navigate(forecastPathFor(station.id))}
      title={`Live air pulse: ${station.name}. Open the forecast.`}
      aria-label={`Air pulse for ${station.name}: ${
        aqi != null ? `AQI ${aqi}, ${station.category}` : 'no recent data'
      }. Open the forecast.`}
      className="glass inline-flex h-9 cursor-pointer items-center gap-2.5 rounded-full border border-line px-3 text-sm text-ink transition-colors hover:border-accent"
    >
      <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
        {color && <span className="animate-pulse-ring absolute inset-0 rounded-full" style={{ backgroundColor: color }} />}
        <span className="relative h-2.5 w-2.5 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: color ?? 'var(--v-border)' }} />
      </span>
      <span className="hidden max-w-[9rem] truncate text-ink-muted sm:inline">{station.name}</span>
      <span className="font-semibold tabular-nums">{aqi ?? '—'}</span>
      <span className="hidden text-xs text-ink-muted md:inline">{aqi != null ? station.category : 'No recent data'}</span>
    </button>
  )
}

function AlertBell() {
  const { alerts } = useShell()
  const count = alerts.data?.alerts.length ?? 0
  const severe = alerts.data?.alerts.some((a) => a.category === 'Severe') ?? false
  return (
    <Link
      to="/app/alerts"
      aria-label={count ? `Alerts: ${count} active` : 'Alerts: none active'}
      title={count ? `${count} active alert${count === 1 ? '' : 's'}` : 'No active alerts'}
      className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-ink-muted transition-colors hover:border-accent hover:text-ink"
    >
      <NavIcon name="bell" size={17} />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[0.62rem] font-semibold text-white tabular-nums"
          style={{ backgroundColor: severe ? AQI_COLORS.Severe : AQI_COLORS['Very Poor'] }}
        >
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}

export default function TopBar({ onMenu }: { onMenu: () => void }) {
  const { pathname } = useLocation()
  const { selected, openPalette } = useShell()
  const meta = routeMeta(pathname)
  const replay = selected?.mode === 'replay' && selected.issued_at
  const live = !replay && selected?.station.data_status === 'live' && selected.issued_at
  const noData = !replay && isInactive(selected?.station)

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line/70 bg-canvas/80 px-4 backdrop-blur-md sm:px-6">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open navigation"
        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-line text-ink-muted hover:text-ink lg:hidden"
      >
        <NavIcon name="menu" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-2 text-sm">
          <li className="hidden text-ink-muted sm:block">{meta.section}</li>
          <li aria-hidden="true" className="hidden text-ink-muted/50 sm:block">/</li>
          <li aria-current="page" className="truncate font-medium text-ink">
            {meta.title}
          </li>
        </ol>
      </nav>

      {replay && (
        <span
          title="The forecast shown is a past forecast replayed against what actually happened"
          className="hidden items-center gap-2 rounded-full border border-gold/50 bg-gold/10 px-3 py-1 text-xs text-ink xl:inline-flex"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold" />
          Replay · issued {formatDateTime(replay)} IST
        </span>
      )}
      {live && (
        <span
          title="Live OpenAQ readings; the forecast is re-issued every hour"
          className="hidden items-center gap-2 rounded-full border border-success/50 bg-success/10 px-3 py-1 text-xs text-ink xl:inline-flex"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
          {liveLabel(live)}
        </span>
      )}
      {noData && (
        <span className="hidden items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-ink-muted xl:inline-flex">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ink-muted/60" />
          No recent data
        </span>
      )}

      <AirPulseChip />
      <AlertBell />

      <button
        type="button"
        onClick={openPalette}
        aria-label="Search pages and stations"
        aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
        className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line px-3 text-sm text-ink-muted transition-colors hover:border-accent hover:text-ink"
      >
        <NavIcon name="search" size={16} />
        <span className="hidden md:inline">Search</span>
        <kbd className="hidden rounded border border-line px-1.5 py-px font-sans text-[0.65rem] text-ink-muted sm:inline">
          {IS_MAC ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
    </header>
  )
}
