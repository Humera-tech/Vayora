/** GRAP display helpers. Thresholds come from the API (app/core/grap.py); only colours live here. */
import type { GrapEscalation, GrapStage } from '../api/municipal'
import { AQI_COLORS } from './aqiColors'
import { formatDayTime, formatPercent } from './formatters'

/** Four bands, escalating; built from the CPCB palette so they read as data. */
export const STAGE_COLORS: Record<GrapStage, string> = {
  I: AQI_COLORS.Poor,
  II: AQI_COLORS['Very Poor'],
  III: AQI_COLORS.Severe,
  IV: '#3d0012',
}

export const STAGE_ORDER: readonly GrapStage[] = ['I', 'II', 'III', 'IV']

export function stageLabel(stage: GrapStage | null): string {
  return stage ? `Stage ${stage}` : 'Below Stage I'
}

/** "Stage III likely in ~18 h (Tue 22:00, 71%)" */
export function countdownText(e: GrapEscalation): string {
  if (!e.likely_at || e.hours_until == null || e.prob_at == null) return `Stage ${e.stage} not likely in the next 72 h`
  const when = e.hours_until <= 0 ? 'now' : `in ~${e.hours_until} h`
  return `Stage ${e.stage} likely ${when} (${formatDayTime(e.likely_at)}, ${formatPercent(e.prob_at)})`
}
