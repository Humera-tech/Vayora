/** Distance helpers for "Use my location". */

const EARTH_RADIUS_KM = 6371

/** Great-circle distance in km (haversine). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function nearest<T extends { lat: number; lon: number }>(
  items: readonly T[],
  lat: number,
  lon: number,
): { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null
  for (const item of items) {
    const km = distanceKm(lat, lon, item.lat, item.lon)
    if (!best || km < best.km) best = { item, km }
  }
  return best
}
