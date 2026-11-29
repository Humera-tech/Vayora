/**
 * Leaflet setup shared by every map: CSS and marker icons that work with Vite.
 * Basemap tiles live in tiles.ts / BaseTiles.tsx.
 *
 * Leaflet finds its default marker images by reading a CSS url at runtime, which breaks
 * once Vite fingerprints the files. Importing the PNGs gives Vite-resolved URLs instead.
 */
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow })

export const DELHI_CENTER: [number, number] = [28.6139, 77.209]
