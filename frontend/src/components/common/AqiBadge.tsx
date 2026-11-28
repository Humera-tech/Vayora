/**
 * AqiBadge — small AQI pill: CPCB colour dot, value and category.
 * Pass `aqi` (category is derived) or just `category` to show the category alone.
 */
import { AQI_COLORS, getAqiCategory, type AqiCategory } from '../../utils/aqiColors'

interface AqiBadgeProps {
  aqi?: number | null
  category?: AqiCategory | null
  size?: 'sm' | 'md'
  showValue?: boolean
  showCategory?: boolean
  className?: string
}

export default function AqiBadge({
  aqi,
  category,
  size = 'md',
  showValue = true,
  showCategory = true,
  className = '',
}: AqiBadgeProps) {
  const cat = category ?? (aqi != null ? getAqiCategory(aqi) : null)
  const sizing = size === 'sm' ? 'gap-1.5 px-2 py-0.5 text-[0.7rem]' : 'gap-2 px-2.5 py-1 text-xs'
  const base = `inline-flex items-center whitespace-nowrap rounded-full border font-sans font-medium leading-normal ${sizing} ${className}`

  if (!cat) {
    return <span className={`${base} border-line text-ink-muted`}>No data</span>
  }

  const color = AQI_COLORS[cat]
  const label = [showValue && aqi != null ? `AQI ${Math.round(aqi)}` : null, cat].filter(Boolean).join(', ')
  return (
    <span
      className={`${base} text-ink`}
      style={{ borderColor: `${color}80`, backgroundColor: `${color}1f` }}
      aria-label={label}
    >
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: color }} />
      {showValue && aqi != null && <span className="tabular-nums">{Math.round(aqi)}</span>}
      {showCategory && <span className={showValue && aqi != null ? 'text-ink-muted' : ''}>{cat}</span>}
    </span>
  )
}
