/**
 * Basemap tile config shared by every Leaflet map (keyless).
 * Primary: Esri Canvas (World Dark/Light Gray Base + Reference labels), by theme.
 * Fallback: OpenStreetMap standard tiles, dark-filtered in dark mode (tile pane only),
 * used once several Esri tiles fail to load.
 */
import type { Theme } from '../../context/themeContext'

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'

export const TILE_MAX_ZOOM = 16

export const ESRI_TILES: Record<Theme, { base: string; labels: string }> = {
  dark: {
    base: `${ESRI}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
  light: {
    base: `${ESRI}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
}

export const ESRI_ATTRIBUTION = 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

/** Esri tile errors (per map) before switching to OSM. */
export const TILE_ERROR_LIMIT = 4

/** Class put on the map container when OSM tiles are dark-filtered (see index.css). */
export const OSM_DARK_CLASS = 'vy-osm-dark'

/** Pane for the label overlay: above the AQI surface (overlayPane, 400), below markers (600). */
export const LABELS_PANE = 'vy-labels'
export const LABELS_PANE_Z = 450
