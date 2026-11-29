/** TimeSlider — Now / +24h / +48h / +72h selector for the AQI map. */
import SegmentedControl from '../forecast/SegmentedControl'
import type { MapOffset } from '../../types'

const OPTIONS: readonly { value: MapOffset; label: string }[] = [
  { value: 0, label: 'Now' },
  { value: 24, label: '+24h' },
  { value: 48, label: '+48h' },
  { value: 72, label: '+72h' },
]

export default function TimeSlider({ value, onChange }: { value: MapOffset; onChange: (v: MapOffset) => void }) {
  return <SegmentedControl label="Map time" options={OPTIONS} value={value} onChange={onChange} />
}
