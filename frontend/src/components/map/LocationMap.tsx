/**
 * LocationMap — small Leaflet map with one pin.
 * Editable (onChange given): tap the map to place the pin, drag it to adjust.
 * Read-only: just shows the pin. Tiles follow the app theme (CARTO dark/light).
 * `focus` re-centres the map when it changes (e.g. after "Use my location"), so
 * dragging the pin doesn't make the map jump.
 */
import { useEffect } from 'react'
import type { LeafletEventHandlerFnMap } from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { useTheme } from '../../hooks/useTheme'
import { DELHI_CENTER, TILE_ATTRIBUTION, TILE_URLS } from './leafletSetup'

export interface LatLon {
  lat: number
  lon: number
}

interface LocationMapProps {
  position: LatLon | null
  onChange?: (pos: LatLon) => void
  focus?: LatLon | null
  className?: string
}

const PIN_ZOOM = 16

function ClickToPlace({ onPick }: { onPick: (pos: LatLon) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lon: e.latlng.lng }) })
  return null
}

function FocusOn({ target }: { target: LatLon | null | undefined }) {
  const map = useMap()
  useEffect(() => {
    if (target) map.setView([target.lat, target.lon], Math.max(map.getZoom(), PIN_ZOOM))
  }, [map, target])
  return null
}

export default function LocationMap({ position, onChange, focus, className = '' }: LocationMapProps) {
  const { theme } = useTheme()
  const editable = Boolean(onChange)
  const handlers: LeafletEventHandlerFnMap = {
    dragend: (e) => {
      const ll = e.target.getLatLng()
      onChange?.({ lat: ll.lat, lon: ll.lng })
    },
  }

  return (
    <div className={`overflow-hidden rounded-xl border border-line ${className}`}>
      <MapContainer
        center={position ? [position.lat, position.lon] : DELHI_CENTER}
        zoom={position ? PIN_ZOOM : 11}
        scrollWheelZoom={false}
        className="h-full w-full"
        attributionControl
      >
        {/* key: remount on theme change so the tile set swaps cleanly */}
        <TileLayer key={theme} url={TILE_URLS[theme]} attribution={TILE_ATTRIBUTION} subdomains="abcd" maxZoom={20} />
        {position && (
          <Marker
            position={[position.lat, position.lon]}
            draggable={editable}
            eventHandlers={editable ? handlers : undefined}
            keyboard={false}
          />
        )}
        {onChange && <ClickToPlace onPick={onChange} />}
        <FocusOn target={focus ?? null} />
      </MapContainer>
    </div>
  )
}
