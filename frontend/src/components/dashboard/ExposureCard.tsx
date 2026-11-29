/** ExposureCard — dashboard summary: "Today's exposure: mostly Very Poor (14 h) · ≈ 8 cigarettes". */
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { getExposure } from '../../api/exposure'
import { useApiResource } from '../../hooks/useApiResource'
import { useAuth } from '../../hooks/useAuth'
import { AQI_COLORS } from '../../utils/aqiColors'
import { readProfile } from '../../utils/exposureProfile'
import Skeleton from '../common/Skeleton'

export default function ExposureCard({ stationId }: { stationId: number | null }) {
  const { user } = useAuth()
  const profile = readProfile(user?.role)
  const load = useCallback((signal: AbortSignal) => getExposure(stationId!, profile, signal), [stationId, profile])
  const { data, loading, error } = useApiResource(stationId === null ? null : `exposure:${stationId}:${profile}`, load)

  const d = data?.dominant
  return (
    <Link
      to="/app/exposure"
      className="block rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft transition-colors hover:border-accent sm:p-6"
    >
      <p className="eyebrow">My exposure</p>
      {loading ? (
        <Skeleton className="mt-3 h-6 w-3/4" />
      ) : error || !data || !d ? (
        <p className="mt-2 text-sm text-ink-muted">See how much polluted air you breathed today →</p>
      ) : (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[1.02rem] text-ink">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: AQI_COLORS[d.category] }} />
          <span>
            Today&apos;s exposure: mostly <span className="font-semibold">{d.category}</span> ({d.hours} h)
            {data.cigarettes && <> · ≈ {Math.round(data.cigarettes.value)} cigarette{Math.round(data.cigarettes.value) === 1 ? '' : 's'} equivalent</>}
          </span>
          <span className="text-sm text-ink-muted">→</span>
        </p>
      )}
    </Link>
  )
}
