/**
 * BaseTiles — the themed basemap for any <MapContainer>. Renders Esri base + labels
 * (from tiles.ts) and switches to OpenStreetMap after several tile errors. Once Esri
 * has failed in this session, later maps start on OSM straight away.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pane, TileLayer, useMap } from 'react-leaflet'
import { useTheme } from '../../hooks/useTheme'
import {
  ESRI_ATTRIBUTION,
  ESRI_TILES,
  LABELS_PANE,
  LABELS_PANE_Z,
  OSM_ATTRIBUTION,
  OSM_DARK_CLASS,
  OSM_TILES,
  TILE_ERROR_LIMIT,
  TILE_MAX_ZOOM,
} from './tiles'

let esriFailed = false

export default function BaseTiles() {
  const { theme } = useTheme()
  const map = useMap()
  const [fallback, setFallback] = useState(esriFailed)
  const errors = useRef(0)

  // Dark-filter the tile pane only while OSM is shown in dark mode.
  useEffect(() => {
    const el = map.getContainer()
    el.classList.toggle(OSM_DARK_CLASS, fallback && theme === 'dark')
    return () => el.classList.remove(OSM_DARK_CLASS)
  }, [map, fallback, theme])

  const handlers = useMemo(
    () => ({
      tileerror: () => {
        errors.current += 1
        if (errors.current >= TILE_ERROR_LIMIT) {
          esriFailed = true
          setFallback(true)
        }
      },
    }),
    [],
  )

  if (fallback) {
    return <TileLayer key="osm" url={OSM_TILES} attribution={OSM_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} />
  }

  const tiles = ESRI_TILES[theme]
  return (
    <>
      {/* key: remount on theme change so the tile set swaps cleanly */}
      <TileLayer key={`base-${theme}`} url={tiles.base} attribution={ESRI_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} eventHandlers={handlers} />
      <Pane name={LABELS_PANE} style={{ zIndex: LABELS_PANE_Z, pointerEvents: 'none' }}>
        <TileLayer key={`labels-${theme}`} url={tiles.labels} maxZoom={TILE_MAX_ZOOM} eventHandlers={handlers} />
      </Pane>
    </>
  )
}
