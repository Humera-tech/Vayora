/**
 * SurfaceOverlay — the interpolated AQI grid as one soft image under the markers.
 * One canvas pixel per ~1 km cell, coloured by CPCB category, alpha = base × confidence
 * (so it fades away from stations); the browser's smooth upscaling softens the edges.
 */
import { useMemo } from 'react'
import { ImageOverlay } from 'react-leaflet'
import type { MapSurface } from '../../types'
import { getAqiColor } from '../../utils/aqiColors'

const BASE_ALPHA = 0.5

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function toDataUrl(surface: MapSurface): string | null {
  const { rows, cols } = surface.grid
  if (!rows || !cols || surface.cells.length !== rows * cols) return null
  const canvas = document.createElement('canvas')
  canvas.width = cols
  canvas.height = rows
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const img = ctx.createImageData(cols, rows)
  surface.cells.forEach((cell, i) => {
    const [r, g, b] = hexToRgb(getAqiColor(cell.aqi))
    const o = i * 4
    img.data[o] = r
    img.data[o + 1] = g
    img.data[o + 2] = b
    img.data[o + 3] = Math.round(255 * BASE_ALPHA * cell.confidence)
  })
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL('image/png')
}

export default function SurfaceOverlay({ surface }: { surface: MapSurface }) {
  const url = useMemo(() => toDataUrl(surface), [surface])
  if (!url) return null
  const { lat_min, lat_max, lon_min, lon_max } = surface.grid
  return (
    <ImageOverlay
      key={url}
      url={url}
      bounds={[
        [lat_min, lon_min],
        [lat_max, lon_max],
      ]}
      className="aqi-surface"
      interactive={false}
    />
  )
}
