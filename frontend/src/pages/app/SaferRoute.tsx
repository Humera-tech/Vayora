/**
 * SaferRoute (/app/route) — compare route alternatives by estimated pollution exposure.
 * Set From/To by clicking the map, "Use my location" or a station quick pick; choose
 * walk / bike / drive and a departure (now, +1 h, +3 h or any hour in the next 72).
 * GET /route/compare returns OSRM alternatives ranked by exposure (AQI × minutes);
 * the cleanest is drawn in gold, others in grey, with a "leave later" tip.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Polyline, useMap, useMapEvents } from 'react-leaflet'
import { getApiErrorMessage } from '../../api/client'
import { compareRoutes, type LatLng, type RouteCompare, type RouteOption, type TravelMode } from '../../api/route'
import AqiBadge from '../../components/common/AqiBadge'
import Button from '../../components/common/Button'
import { ErrorState } from '../../components/common/StatePanels'
import SegmentedControl from '../../components/forecast/SegmentedControl'
import BaseTiles from '../../components/map/BaseTiles'
import { DELHI_CENTER } from '../../components/map/leafletSetup'
import { useGeolocation } from '../../hooks/useGeolocation'
import { useShell } from '../../hooks/useShell'
import { formatDayTime, formatTime } from '../../utils/formatters'
import BeforeYouGo from '../../components/health/BeforeYouGo'
import HealthProfilePicker from '../../components/health/HealthProfilePicker'
import { getAqiCategory } from '../../utils/aqiColors'
import { categoryRank } from '../../utils/healthPrecautions'

type Point = LatLng & { label: string }
type Depart = 'now' | '1' | '3' | 'custom'

const MODES: readonly { value: TravelMode; label: string }[] = [
  { value: 'walk', label: 'Walk' },
  { value: 'bike', label: 'Bike' },
  { value: 'drive', label: 'Drive' },
]
const DEPARTS: readonly { value: Depart; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: '1', label: '+1 h' },
  { value: '3', label: '+3 h' },
  { value: 'custom', label: 'Custom' },
]
const HOUR = 3_600_000

function pinIcon(letter: string, tone: 'from' | 'to'): L.DivIcon {
  return L.divIcon({
    className: 'route-pin-wrap',
    html: `<span class="route-pin route-pin-${tone}">${letter}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  })
}
const FROM_ICON = pinIcon('A', 'from')
const TO_ICON = pinIcon('B', 'to')

function ClickToSet({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lon: e.latlng.lng }) })
  return null
}

function FitTo({ routes }: { routes: RouteOption[] }) {
  const map = useMap()
  useEffect(() => {
    const pts = routes.flatMap((r) => r.geometry)
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts.map(([la, lo]) => [la, lo] as [number, number])), { padding: [40, 40] })
  }, [map, routes])
  return null
}

function minutes(s: number): string {
  const m = Math.round(s / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

function routeName(r: RouteOption, i: number): string {
  if (r.is_cleanest && r.is_fastest) return 'Cleanest & fastest'
  if (r.is_cleanest) return 'Cleanest'
  if (r.is_fastest) return 'Fastest'
  return `Alternative ${i}`
}

function Summary({ data }: { data: RouteCompare }) {
  const clean = data.routes[0]
  const fast = data.routes.find((r) => r.is_fastest) ?? clean
  if (data.routes.length < 2 || clean.id === fast.id) {
    return <p className="text-[1.02rem] text-ink">{data.routes.length < 2 ? 'Only one route was found.' : 'The fastest route is also the cleanest.'}</p>
  }
  const extra = Math.round(clean.extra_min_vs_fastest)
  return (
    <p className="text-[1.02rem] text-ink">
      <span className="font-semibold">Cleanest route:</span> {Math.round(clean.pct_less_than_fastest)}% less exposure,{' '}
      {extra > 0 ? `+${extra} min` : extra < 0 ? `${extra} min` : 'same time'}.
    </p>
  )
}

export default function SaferRoute() {
  const { overview, selected } = useShell()
  const geo = useGeolocation()
  const [from, setFrom] = useState<Point | null>(null)
  const [to, setTo] = useState<Point | null>(null)
  const [picking, setPicking] = useState<'from' | 'to'>('from')
  const [mode, setMode] = useState<TravelMode>('walk')
  const [depart, setDepart] = useState<Depart>('now')
  const [customH, setCustomH] = useState(6)
  const [data, setData] = useState<RouteCompare | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeId, setActiveId] = useState<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [clockNow] = useState(() => Date.now())

  const stations = (overview.data ?? []).map((o) => o.station)
  // "Now" is the issue time in a replay, the clock otherwise (labels for custom hours).
  const baseNow = selected?.mode === 'replay' && selected.issued_at ? Date.parse(selected.issued_at) : clockNow
  const departInH = depart === 'now' ? 0 : depart === 'custom' ? customH : Number(depart)
  const hourOptions = useMemo(() => Array.from({ length: 72 }, (_, h) => h), [])

  useEffect(() => () => abortRef.current?.abort(), [])

  function pick(p: LatLng) {
    const label = `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`
    if (picking === 'from') {
      setFrom({ ...p, label })
      setPicking('to')
    } else {
      setTo({ ...p, label })
    }
  }

  async function locateMe() {
    try {
      const c = await geo.request()
      setFrom({ lat: c.lat, lon: c.lon, label: 'My location' })
      setPicking('to')
    } catch {
      /* geo.error is shown below */
    }
  }

  function quickPick(which: 'from' | 'to', id: string) {
    const s = stations.find((st) => String(st.id) === id)
    if (!s) return
    const p = { lat: s.lat, lon: s.lon, label: s.name }
    if (which === 'from') {
      setFrom(p)
      setPicking('to')
    } else setTo(p)
  }

  async function run(departOverride?: number) {
    if (!from || !to) return
    abortRef.current?.abort()
    const c = new AbortController()
    abortRef.current = c
    setLoading(true)
    setError(null)
    try {
      const res = await compareRoutes({ from, to, mode, depart_in_h: departOverride ?? departInH }, c.signal)
      setData(res)
      setActiveId(res.routes[0]?.id ?? null)
    } catch (err) {
      if (!c.signal.aborted) setError(getApiErrorMessage(err))
    } finally {
      if (!c.signal.aborted) setLoading(false)
    }
  }

  function applyTip(h: number) {
    setDepart('custom')
    setCustomH(h)
    void run(h)
  }

  // The route the user is looking at (cleanest by default) drives the health card.
  const chosen = data ? (data.routes.find((r) => r.id === activeId) ?? data.routes[0] ?? null) : null
  const ordered = data ? [...data.routes].sort((a, b) => Number(a.is_cleanest) - Number(b.is_cleanest)) : [] // cleanest drawn last (on top)

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <p className="eyebrow">Safer route</p>
      <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">Breathe less on the way.</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">
        Compare routes by the pollution you would breathe along them, using live readings and the hourly forecast.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Map */}
        <div className="relative isolate h-[62vh] min-h-[420px] overflow-hidden rounded-2xl border border-line">
          <MapContainer center={DELHI_CENTER} zoom={11} className="h-full w-full">
            <BaseTiles />
            <ClickToSet onPick={pick} />
            {ordered.map((r) => (
              <Polyline
                key={`${r.id}-${r.is_cleanest}-${activeId === r.id}`}
                positions={r.geometry}
                pathOptions={{
                  className: r.is_cleanest ? 'vy-route vy-route-clean' : 'vy-route',
                  weight: activeId === r.id ? 7 : 5,
                  dashArray: data?.fallback ? '6 8' : undefined,
                }}
                eventHandlers={{ click: () => setActiveId(r.id) }}
              />
            ))}
            {from && <Marker position={[from.lat, from.lon]} icon={FROM_ICON} title={`From: ${from.label}`} keyboard={false} />}
            {to && <Marker position={[to.lat, to.lon]} icon={TO_ICON} title={`To: ${to.label}`} keyboard={false} />}
            {data && <FitTo routes={data.routes} />}
          </MapContainer>
          <p className="glass pointer-events-none absolute top-3 left-1/2 z-[500] -translate-x-1/2 rounded-full border border-line px-3 py-1 text-xs text-ink">
            Click the map to set {picking === 'from' ? 'the start (A)' : 'the destination (B)'}
          </p>
        </div>

        {/* Panel */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft">
            <div className="space-y-4">
              {(['from', 'to'] as const).map((which) => {
                const p = which === 'from' ? from : to
                return (
                  <div key={which}>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPicking(which)}
                        aria-pressed={picking === which}
                        className={`cursor-pointer text-left text-sm ${picking === which ? 'text-ink' : 'text-ink-muted hover:text-ink'}`}
                      >
                        <span className="font-semibold">{which === 'from' ? 'A · From' : 'B · To'}</span>{' '}
                        <span className="text-ink-muted">{p ? p.label : 'click the map'}</span>
                      </button>
                      {which === 'from' && (
                        <Button variant="link" onClick={locateMe} loading={geo.status === 'locating'} loadingText="Locating…" className="text-xs">
                          Use my location
                        </Button>
                      )}
                    </div>
                    <select
                      aria-label={`Quick pick a station as ${which === 'from' ? 'start' : 'destination'}`}
                      value=""
                      onChange={(e) => quickPick(which, e.target.value)}
                      className="mt-2 h-10 w-full cursor-pointer rounded-xl border border-line bg-canvas/50 px-3 text-sm text-ink"
                    >
                      <option value="">Quick pick: a station…</option>
                      {stations.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              })}
              {geo.error && <p className="text-xs text-danger">{geo.error}</p>}

              <SegmentedControl label="Travel mode" options={MODES} value={mode} onChange={setMode} />
              <div className="space-y-2">
                <SegmentedControl label="Departure" options={DEPARTS} value={depart} onChange={setDepart} />
                {depart === 'custom' && (
                  <select
                    aria-label="Departure time"
                    value={customH}
                    onChange={(e) => setCustomH(Number(e.target.value))}
                    className="h-10 w-full cursor-pointer rounded-xl border border-line bg-canvas/50 px-3 text-sm text-ink"
                  >
                    {hourOptions.map((h) => (
                      <option key={h} value={h}>
                        {formatDayTime(baseNow + h * HOUR)} IST{h === 0 ? ' (now)' : ` (+${h} h)`}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <Button onClick={() => void run()} disabled={!from || !to} loading={loading} loadingText="Comparing routes…" fullWidth>
                Compare routes
              </Button>
            </div>
          </section>

          <HealthProfilePicker />

          {error && <ErrorState title="We couldn't compare routes." message={error} onRetry={() => void run()} />}

          {data && !error && (
            <section className="space-y-4 rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft" aria-live="polite">
              {data.fallback && data.error && (
                <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-ink">
                  {data.error}
                </p>
              )}
              <Summary data={data} />
              <p className="text-xs text-ink-muted">
                Leaving {formatDayTime(data.depart_at)} IST · {data.mode === 'replay' ? 'replay forecast' : 'live readings + forecast'}
              </p>

              <ul className="space-y-2">
                {data.routes.map((r, i) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(r.id)}
                      aria-pressed={activeId === r.id}
                      className={[
                        'w-full cursor-pointer rounded-xl border p-3 text-left transition-colors',
                        activeId === r.id ? 'border-accent-soft bg-canvas/40' : 'border-line/70 hover:border-accent',
                      ].join(' ')}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-medium text-ink">
                          <span aria-hidden="true" className={`h-1 w-5 rounded-full ${r.is_cleanest ? 'bg-gold' : 'bg-ink-muted/60'}`} />
                          {routeName(r, i)}
                        </span>
                        <AqiBadge aqi={Math.round(r.avg_aqi)} size="sm" />
                      </span>
                      <span className="mt-2 grid grid-cols-3 gap-2 text-xs text-ink-muted">
                        <span>
                          <span className="block text-ink tabular-nums">{minutes(r.duration_s)}</span>time
                        </span>
                        <span>
                          <span className="block text-ink tabular-nums">{(r.distance_m / 1000).toFixed(1)} km</span>distance
                        </span>
                        <span>
                          <span className="block text-ink tabular-nums">{r.exposure_index.toFixed(0)}</span>exposure (AQI·h)
                        </span>
                      </span>
                      {!r.is_fastest && r.pct_less_than_fastest !== 0 && (
                        <span className="mt-1.5 block text-xs text-ink-muted">
                          {r.pct_less_than_fastest > 0
                            ? `${Math.round(r.pct_less_than_fastest)}% less exposure than the fastest`
                            : `${Math.round(-r.pct_less_than_fastest)}% more exposure than the fastest`}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>

              {data.tip && (
                <div className="rounded-xl border border-success/50 bg-success/5 p-3 text-sm text-ink">
                  <p>
                    Leave at <span className="font-semibold">{formatTime(data.tip.depart_at)}</span> instead to cut exposure by{' '}
                    <span className="font-semibold">{Math.round(data.tip.pct_less)}%</span> (average AQI ~{Math.round(data.tip.avg_aqi)}).
                  </p>
                  <Button variant="link" onClick={() => applyTip(data.tip!.depart_in_h)} className="mt-1 text-xs">
                    Use this time
                  </Button>
                </div>
              )}

              {data.notes.map((n) => (
                <p key={n} className="text-xs text-ink-muted">
                  {n}
                </p>
              ))}
              <p className="text-xs text-ink-muted">
                Exposure is estimated from nearby stations (the same method as the AQI map), so treat it as a guide, not a measurement.
              </p>
            </section>
          )}

          {data && !error && chosen && (
            <BeforeYouGo
              avgAqi={chosen.avg_aqi}
              maxAqi={chosen.max_aqi}
              durationMin={chosen.duration_s / 60}
              mode={data.travel_mode}
              breakdown={chosen.minutes_by_category}
              total={chosen.duration_s / 60}
              unit="min"
              where="on this route"
              suggestion={
                data.tip && categoryRank(data.tip.category) < categoryRank(getAqiCategory(chosen.avg_aqi))
                  ? {
                      text: `Leave at ${formatTime(data.tip.depart_at)} instead: average AQI ~${Math.round(data.tip.avg_aqi)} (${data.tip.category}), ${Math.round(data.tip.pct_less)}% less exposure.`,
                      actionLabel: 'Use this time',
                      onApply: () => applyTip(data.tip!.depart_in_h),
                    }
                  : null
              }
            />
          )}
        </aside>
      </div>
    </main>
  )
}
