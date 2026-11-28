/**
 * Date/time and number formatters. Times are always shown in IST (Asia/Kolkata),
 * whatever the browser's own time zone.
 */
const TZ = 'Asia/Kolkata'
const HOUR_MS = 3_600_000

const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const weekdayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short' })
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' })
const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' })

type DateInput = string | number | Date

const toDate = (d: DateInput) => (d instanceof Date ? d : new Date(d))

/** "02:00" */
export function formatTime(d: DateInput): string {
  return timeFmt.format(toDate(d))
}

/** "Thu" */
export function formatWeekday(d: DateInput): string {
  return weekdayFmt.format(toDate(d))
}

/** "Thu 02:00" */
export function formatDayTime(d: DateInput): string {
  return `${formatWeekday(d)} ${formatTime(d)}`
}

/** "28 Nov, 14:00" */
export function formatDateTime(d: DateInput): string {
  return `${dateFmt.format(toDate(d))}, ${formatTime(d)}`
}

/** Hour of day in IST, 0–23. */
export function istHour(d: DateInput): number {
  return Number(hourFmt.format(toDate(d))) % 24
}

/** "2026-11-28" in IST — for same-day comparisons. */
export function istDayKey(d: DateInput): string {
  return dayKeyFmt.format(toDate(d))
}

/**
 * A window whose end is exclusive: "Thu, 02:00–08:00", or "Thu 22:00 – Fri 06:00"
 * when it crosses midnight.
 */
export function formatWindow(start: DateInput, end: DateInput): string {
  const s = toDate(start)
  const e = toDate(end)
  const lastHour = new Date(e.getTime() - 1)
  if (istDayKey(s) === istDayKey(lastHour)) {
    return `${formatWeekday(s)}, ${formatTime(s)}–${formatTime(e)}`
  }
  return `${formatDayTime(s)} – ${formatDayTime(e)}`
}

/** "3 h ago", "2 days ago", "just now". */
export function formatAgo(d: DateInput, now: number): string {
  const hours = Math.floor((now - toDate(d).getTime()) / HOUR_MS)
  if (hours < 1) return 'just now'
  if (hours < 48) return `${hours} h ago`
  return `${Math.floor(hours / 24)} days ago`
}

/** 0.684 -> "68%" */
export function formatPercent(p: number): string {
  return `${Math.round(p * 100)}%`
}

export function formatAqi(v: number | null | undefined): string {
  return v == null ? '—' : String(Math.round(v))
}

export function formatKm(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`
}

const longDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })

/** "Saturday 28 November" */
export function formatLongDate(d: DateInput): string {
  return longDateFmt.format(toDate(d)).replace(',', '')
}
