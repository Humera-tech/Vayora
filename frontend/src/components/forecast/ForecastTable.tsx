/** ForecastTable — hourly forecast rows (IST): time, P50 + category, range, risk probabilities. */
import type { ForecastPoint } from '../../types'
import { formatPercent, formatTime, formatWeekday, istDayKey } from '../../utils/formatters'
import AqiBadge from '../common/AqiBadge'

function Prob({ value }: { value: number }) {
  return <span className={value >= 0.5 ? 'font-semibold text-ink' : 'text-ink-muted'}>{formatPercent(value)}</span>
}

export default function ForecastTable({ points }: { points: ForecastPoint[] }) {
  return (
    <div className="max-h-[420px] overflow-auto rounded-xl border border-line/60">
      <table className="w-full min-w-[520px] text-left text-sm">
        <caption className="sr-only">Hourly AQI forecast, times in IST</caption>
        <thead className="sticky top-0 z-10 bg-base text-[0.68rem] tracking-[0.16em] text-ink-muted uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Time (IST)</th>
            <th scope="col" className="px-4 py-3 font-medium">Forecast</th>
            <th scope="col" className="px-4 py-3 font-medium">Range (P10–P90)</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Very Poor+</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Severe</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {points.map((p, i) => {
            const newDay = i === 0 || istDayKey(p.target_ts) !== istDayKey(points[i - 1].target_ts)
            return (
              <tr key={p.target_ts} className={`border-t ${newDay ? 'border-line' : 'border-line/40'}`}>
                <td className="px-4 py-2.5 whitespace-nowrap text-ink">
                  <span className={`inline-block w-9 ${newDay ? 'font-semibold' : 'text-transparent'}`} aria-hidden={!newDay}>
                    {formatWeekday(p.target_ts)}
                  </span>
                  {formatTime(p.target_ts)}
                </td>
                <td className="px-4 py-2.5">
                  <AqiBadge aqi={p.p50} category={p.category} size="sm" />
                </td>
                <td className="px-4 py-2.5 text-ink-muted">
                  {Math.round(p.p10)}–{Math.round(p.p90)}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Prob value={p.prob_very_poor} />
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Prob value={p.prob_severe} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
