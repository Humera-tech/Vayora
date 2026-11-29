/**
 * MapView (/app/map) — live AQI map of Delhi.
 * Station markers (CPCB colour + value) on Esri basemap tiles (OSM fallback), a Now/+24h/+48h/+72h control
 * (forecast P50 at that hour), and an optional estimated surface interpolated on the
 * backend (IDW, ~1 km cells, fading beyond 5 km from a station). Clicking a station
 * opens a side panel with its 72-hour outlook.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import { AttributionControl, MapContainer, Marker, ZoomControl } from 'react-leaflet'
import { DELHI_CENTER } from '../../components/map/leafletSetup'
import BaseTiles from '../../components/map/BaseTiles'
import SurfaceOverlay from '../../components/map/SurfaceOverlay'
import ComplaintLayer from '../../components/map/ComplaintLayer'
import { useAuth } from '../../hooks/useAuth'
import TimeSlider from '../../components/map/TimeSlider'
import MapLegend from '../../components/map/MapLegend'
import AqiBadge from '../../components/common/AqiBadge'
import Skeleton from '../../components/common/Skeleton'
import Loader from '../../components/common/Loader'
import NavIcon from '../../components/layout/NavIcon'
import { getMapSurface } from '../../api/map'
import { useApiResource } from '../../hooks/useApiResource'
import { useForecast } from '../../hooks/useForecast'
import { useShell } from '../../hooks/useShell'
import type { ForecastPoint, MapOffset, MapStation, MapSurface } from '../../types'
import { formatDayTime, formatPercent } from '../../utils/formatters'
import { forecastPathFor } from '../../utils/selectedStation'
import { isInactive, liveLabel } from '../../utils/dataStatus'

const MARKER_SIZE = 38

function textOn(hex: string): string {
  const v = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#141619' : '#ffffff'
}

function markerIcon(s: MapStation, selected: boolean): L.DivIcon {
  const bg = s.color ?? '#6b6b6b'
  const label = s.aqi != null ? String(s.aqi) : '–'
  return L.divIcon({
    className: 'aqi-marker-wrap',
    html: `<span class="aqi-marker${selected ? ' is-selected' : ''}" style="background:${bg};color:${textOn(bg)}">${label}</span>`,
    iconSize: [MARKER_SIZE, MARKER_SIZE],
    iconAnchor: [MARKER_SIZE / 2, MARKER_SIZE / 2],
  })
}

// --- Side panel ------------------------------------------------------------------

function MiniSparkline({ points }: { points: ForecastPoint[] }) {
  if (points.length < 2) return null
  const W = 260
  const H = 56
  const max = Math.max(300, ...points.map((p) => p.p90))
  const x = (i: number) => (i / (points.length - 1)) * W
  const y = (v: number) => H - 3 - (Math.min(v, 500) / max) * (H - 6)
  const band =
    points.map((p, i) => `${x(i)},${y(p.p90)}`).join(' ') +
    ' ' +
    points
      .map((p, i) => `${x(i)},${y(p.p10)}`)
      .reverse()
      .join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={band} fill="var(--v-gold)" fillOpacity={0.18} />
      <polyline points={points.map((p, i) => `${x(i)},${y(p.p50)}`).join(' ')} fill="none" stroke="var(--v-gold)" strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function StationPanel({ station, offset, onClose }: { station: MapStation; offset: MapOffset; onClose: () => void }) {
  const navigate = useNavigate()
  const { selectStation } = useShell()
  const fc = useForecast(station.id)
  const f = fc.data?.forecast
  const current = f?.summary.current_aqi ?? null

  return (
    <aside
      aria-label={`${station.name} details`}
      className="glass absolute inset-x-3 bottom-28 z-[500] rounded-2xl border border-line p-5 shadow-soft sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-auto sm:w-80"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{offset === 0 ? 'Now' : `+${offset} h`}</p>
          <h2 className="mt-1 font-display text-2xl leading-tight font-medium text-ink">{station.name}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close station details"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-line text-ink-muted hover:text-ink"
        >
          <NavIcon name="close" size={14} />
        </button>
      </div>

      {isInactive(station) && (
        <p className="mt-3 rounded-xl border border-line/70 bg-canvas/30 px-3 py-2 text-xs text-ink-muted">
          No recent data. This station has not reported in the last few hours, so it is left out of the surface and alerts.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <AqiBadge aqi={station.aqi} />
        {offset !== 0 && current != null && <span className="text-xs text-ink-muted">now {current}</span>}
      </div>

      <div className="mt-4">
        <p className="mb-1 text-[0.7rem] text-ink-muted">Next 72 h (P50 with P10–P90)</p>
        {fc.loading ? <Skeleton className="h-14" /> : f && f.points.length ? <MiniSparkline points={f.points} /> : <p className="text-xs text-ink-muted">No forecast.</p>}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl border border-line/60 bg-canvas/30 p-2.5">
          <dt className="text-[0.68rem] text-ink-muted">{offset === 0 ? 'Max P(Severe), 72 h' : `P(Severe) at +${offset} h`}</dt>
          <dd className="mt-0.5 font-display text-xl text-ink tabular-nums">
            {(() => {
              const p = offset === 0 ? station.p_severe_max_72h : station.p_severe_at
              return p != null ? formatPercent(p) : '—'
            })()}
          </dd>
        </div>
        <div className="rounded-xl border border-line/60 bg-canvas/30 p-2.5">
          <dt className="text-[0.68rem] text-ink-muted">72 h peak</dt>
          <dd className="mt-0.5 font-display text-xl text-ink tabular-nums">
            {f?.summary.peak_aqi != null ? Math.round(f.summary.peak_aqi) : '—'}
            {f?.summary.peak_time && <span className="ml-1.5 font-sans text-[0.68rem] text-ink-muted">{formatDayTime(f.summary.peak_time)}</span>}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => {
          selectStation(station.id)
          navigate(forecastPathFor(station.id))
        }}
        className="mt-4 inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-ink text-sm font-medium text-canvas shadow-soft hover:bg-ink/85"
      >
        Open forecast
      </button>
    </aside>
  )
}

// --- Page ------------------------------------------------------------------------

export default function MapView() {
  const { selected: shellSelected } = useShell()
  const [offset, setOffset] = useState<MapOffset>(0)
  const [showSurface, setShowSurface] = useState(true)
  const [params] = useSearchParams()
  // ?station=<id> (e.g. "Open on map" from the hotspot ranking) opens that station's panel.
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const v = Number(params.get('station'))
    return Number.isInteger(v) && v > 0 ? v : null
  })
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [showComplaints, setShowComplaints] = useState(false)
  const [complaintCount, setComplaintCount] = useState<number | null>(null)
  const [shown, setShown] = useState<MapSurface | null>(null)
  const [legendOpen, setLegendOpen] = useState(() => window.matchMedia('(min-width: 640px)').matches)

  const load = useCallback((signal: AbortSignal) => getMapSurface(offset, signal), [offset])
  const { data, error, loading, reload } = useApiResource(`map:${offset}`, load)
  // Keep the previous surface on screen while the next offset loads (no flicker).
  if (data && data !== shown) setShown(data)
  const surface = data ?? shown

  const selectedStation = surface?.stations.find((s) => s.id === selectedId) ?? null
  const icons = useMemo(
    () => new Map((surface?.stations ?? []).map((s) => [s.id, markerIcon(s, s.id === selectedId)])),
    [surface, selectedId],
  )

  const replay = shellSelected?.mode === 'replay'
  const liveIssued = !replay
    ? (surface?.stations ?? [])
        .filter((s) => s.data_status === 'live' && s.issued_at)
        .map((s) => s.issued_at!)
        .sort()
        .at(-1)
    : undefined
  const inactiveCount = (surface?.stations ?? []).filter(isInactive).length
  const validText = surface?.valid_at
    ? `${offset === 0 ? 'Observed' : 'Forecast for'} ${formatDayTime(surface.valid_at)} IST${replay ? ' · replay' : ''}` +
      (liveIssued ? ` · ${liveLabel(liveIssued)}` : '') +
      (inactiveCount ? ` · ${inactiveCount} station${inactiveCount === 1 ? '' : 's'} with no recent data (grey)` : '')
    : null

  return (
    // Full height under the top bar; -mb-28 cancels the shell's bottom padding here.
    <div className="relative isolate -mb-28 h-[calc(100dvh-4rem)] min-h-[420px]">
      <MapContainer center={DELHI_CENTER} zoom={11} zoomControl={false} attributionControl={false} className="h-full w-full">
        <BaseTiles />
        <ZoomControl position="bottomleft" />
        <AttributionControl position="bottomleft" prefix={false} />
        {showSurface && surface && <SurfaceOverlay surface={surface} />}
        {isAdmin && showComplaints && <ComplaintLayer onCount={setComplaintCount} />}
        {(surface?.stations ?? []).map((s) => (
          <Marker
            key={s.id}
            position={[s.lat, s.lon]}
            icon={icons.get(s.id)!}
            title={`${s.name}: ${s.aqi != null ? `AQI ${s.aqi}, ${s.category}` : 'no data'}`}
            alt={`${s.name} station`}
            eventHandlers={{ click: () => setSelectedId(s.id) }}
            zIndexOffset={s.id === selectedId ? 1000 : 0}
          />
        ))}
      </MapContainer>

      {/* Controls + legend */}
      <div className="glass absolute top-4 left-4 z-[500] w-[min(20rem,calc(100%-2rem))] rounded-2xl border border-line p-4 shadow-soft">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-xl font-medium text-ink">Live AQI map</h1>
          {loading && (
            <span className="text-ink-muted">
              <Loader size={14} label="Updating map" />
            </span>
          )}
        </div>
        <div className="mt-3">
          <TimeSlider value={offset} onChange={setOffset} />
        </div>
        <p className="mt-2 min-h-4 text-xs text-ink-muted" aria-live="polite">
          {validText}
        </p>
        <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={showSurface}
            onChange={(e) => setShowSurface(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-[var(--v-gold)]"
          />
          Show estimated surface
        </label>
        {isAdmin && (
          <div className="mt-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={showComplaints}
                onChange={(e) => setShowComplaints(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[var(--v-gold)]"
              />
              Show complaints
              {showComplaints && complaintCount != null && <span className="text-xs text-ink-muted">({complaintCount})</span>}
            </label>
            {showComplaints && (
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 pl-6 text-[0.68rem] text-ink-muted" aria-hidden="true">
                {([['Received', 'var(--v-text-2)'], ['In progress', 'var(--v-gold)'], ['Resolved', 'var(--v-success)'], ['Rejected', 'var(--v-danger)']] as const).map(([label, c]) => (
                  <span key={label} className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
                    {label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        <details className="mt-3" open={legendOpen} onToggle={(e) => setLegendOpen(e.currentTarget.open)}>
          <summary className="cursor-pointer text-xs text-ink-muted hover:text-ink">Legend</summary>
          <div className="mt-2">
            <MapLegend showSurface={showSurface} />
          </div>
        </details>
        {error && !surface && (
          <div role="alert" className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-ink">
            Couldn't load the map data.{' '}
            <button type="button" onClick={reload} className="cursor-pointer font-medium underline">
              Try again
            </button>
          </div>
        )}
      </div>

      {selectedStation && <StationPanel station={selectedStation} offset={offset} onClose={() => setSelectedId(null)} />}
    </div>
  )
}
