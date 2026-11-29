/**
 * Health precautions engine (frontend only): a short, prioritised checklist from the air
 * along a trip or time window, the trip mode and the user's (device-only) conditions.
 *
 * Wording rules: general and non-prescriptive; never name drugs or doses; medicines are
 * always "as prescribed by your doctor".
 */
import { AQI_BANDS, getAqiCategory, type AqiCategory } from './aqiColors'
import { CONDITIONS, type Condition } from './healthProfile'

export type TripMode = 'walk' | 'bike' | 'drive' | 'outdoor'
export type PrecautionIcon = 'mask' | 'inhaler' | 'pill' | 'heart' | 'clock' | 'phone' | 'water' | 'car' | 'route' | 'pause'

export interface Precaution {
  id: string
  text: string
  icon: PrecautionIcon
  /** Lower = more important. */
  priority: number
}

export interface PrecautionInput {
  avgAqi: number
  maxAqi: number
  durationMin: number
  mode: TripMode
  conditions: readonly Condition[]
}

const MAX_ITEMS = 6
const RANK: Record<AqiCategory, number> = Object.fromEntries(AQI_BANDS.map((b, i) => [b.category, i])) as Record<AqiCategory, number>
const MODERATE = RANK.Moderate
const POOR = RANK.Poor
const VERY_POOR = RANK['Very Poor']
const SEVERE = RANK.Severe

export function categoryRank(c: AqiCategory): number {
  return RANK[c]
}

export function buildPrecautions({ avgAqi, maxAqi, durationMin, mode, conditions }: PrecautionInput): Precaution[] {
  const r = RANK[getAqiCategory(Math.max(avgAqi, maxAqi))]
  const has = (c: Condition) => conditions.includes(c)
  const lungs = has('asthma') || has('copd')
  const vulnerable = has('pregnancy') || has('elderly') || has('children')
  const active = mode === 'walk' || mode === 'bike' || mode === 'outdoor'
  const items: Precaution[] = []
  const add = (id: string, text: string, icon: PrecautionIcon, priority: number) => items.push({ id, text, icon, priority })

  // Condition-specific (scale with AQI).
  if (lungs) {
    if (r >= SEVERE) add('postpone', 'Consider postponing the trip: the air is Severe.', 'pause', 1)
    if (r >= MODERATE) add('reliever', 'Carry your reliever inhaler and any spacer, as prescribed by your doctor.', 'inhaler', 5)
    if (r >= MODERATE) add('action-plan', `Follow your personal ${has('asthma') && has('copd') ? 'asthma / COPD' : has('asthma') ? 'asthma' : 'COPD'} action plan.`, 'inhaler', 8)
    if (r >= VERY_POOR && active) add('no-walk-lungs', 'Avoid walking or cycling while the air is Very Poor or worse.', 'pause', 10)
  }
  if (has('heart')) {
    if (r >= MODERATE) add('heart-meds', 'Carry your heart medicines, as prescribed by your doctor, and your medical card or prescription.', 'heart', 6)
    if (r >= POOR) add('no-rush', 'Avoid exertion and rushing; take it slow.', 'heart', 12)
    if (r >= VERY_POOR && active) add('drive-heart', 'Prefer driving with windows closed over walking or cycling while the air is Very Poor or worse.', 'car', 11)
  }
  if (vulnerable && r >= POOR) {
    add('limit-time', 'Limit time outdoors.', 'clock', 14)
    add('shortest', 'Choose the option with the shortest exposure.', 'route', 16)
    add('peak-hours', 'Avoid the peak pollution hours.', 'clock', 18)
  }
  if (has('diabetes')) {
    if (r >= MODERATE) add('diabetes-kit', 'Carry your usual medicines, as prescribed by your doctor, and a snack.', 'pill', 15)
    if (r >= POOR && durationMin > 30) add('long-exposure', 'Avoid long exposure; break the trip up if you can.', 'clock', 22)
  }

  // Everyone, Poor and above.
  if (r >= POOR) {
    add('mask', 'Wear a well-fitted N95 / FFP2 mask outdoors.', 'mask', r >= VERY_POOR ? 3 : 20)
    add('cleanest', 'Prefer the cleanest route or time shown here.', 'route', 40)
    if (mode === 'drive') add('recirc', 'Keep car windows closed and the AC on recirculate.', 'car', 30)
    if (active) add('easy', 'Avoid strenuous activity on the way.', 'pause', 35)
    add('water', 'Stay hydrated.', 'water', 60)
  } else if (conditions.length === 0) {
    add('ok', 'The air is fine for most people; no special precautions needed.', 'route', 50)
  }

  const always: Precaution = {
    id: 'always',
    text: 'Carry ID and a charged phone, and keep an emergency contact saved in Vayora SOS.',
    icon: 'phone',
    priority: 90,
  }
  const seen = new Set<string>()
  const top = items
    .sort((a, b) => a.priority - b.priority)
    .filter((p) => (seen.has(p.text) ? false : (seen.add(p.text), true)))
    .slice(0, MAX_ITEMS - 1)
  return [...top, always]
}

/** Minutes (or hours) at or above a category, from a per-category breakdown. */
export function amountAtOrAbove(breakdown: Partial<Record<AqiCategory, number>>, category: AqiCategory): number {
  const min = RANK[category]
  return Object.entries(breakdown).reduce((sum, [c, v]) => (RANK[c as AqiCategory] >= min ? sum + (v ?? 0) : sum), 0)
}

/**
 * Risk line, e.g. "Higher risk for asthma on this route: Very Poor for 18 of 25 min".
 * `where` is "on this route" / "in this window"; `unit` is "min" or "h".
 */
export function riskSummary(opts: {
  maxAqi: number
  breakdown: Partial<Record<AqiCategory, number>>
  total: number
  unit: 'min' | 'h'
  where: string
  conditions: readonly Condition[]
}): { tone: 'ok' | 'caution' | 'high'; text: string } {
  const cat = getAqiCategory(opts.maxAqi)
  const r = RANK[cat]
  const amount = Math.round(amountAtOrAbove(opts.breakdown, cat))
  const span = `${cat} for ${amount} of ${Math.round(opts.total)} ${opts.unit}`
  const first = CONDITIONS.find((c) => opts.conditions.includes(c.id))
  if (r < POOR) return { tone: 'ok', text: `Air ${opts.where}: up to ${cat}. Low risk${first ? `, even with ${first.short}` : ''}.` }
  const tone = r >= VERY_POOR ? 'high' : 'caution'
  if (first) return { tone, text: `Higher risk for ${first.short} ${opts.where}: ${span}` }
  return { tone, text: `Air ${opts.where}: ${span}` }
}

/** Show the "Seek help immediately if…" box. */
export function showWarningSigns(conditions: readonly Condition[], maxAqi: number): boolean {
  return conditions.length > 0 || RANK[getAqiCategory(maxAqi)] >= VERY_POOR
}
