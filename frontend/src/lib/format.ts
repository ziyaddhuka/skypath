/**
 * Display helpers.
 *
 * API times look like 2024-03-15T08:30:00-04:00: local wall-clock time plus the airport's offset.
 * To show a time "as the airport's clock reads" we take the local part of the string directly.
 * Passing it through `new Date()` would convert it to the browser's time zone, which is wrong for
 * every airport the user is not standing in.
 */

const MINUTES_PER_HOUR = 60
const MS_PER_DAY = 24 * 60 * 60 * 1000

export function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR)
  const minutes = totalMinutes % MINUTES_PER_HOUR
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

const priceFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** The dataset has no currency field; US dollars are assumed (see README). */
export function formatPrice(amount: number): string {
  return priceFormat.format(amount)
}

/** "2024-03-15T08:30:00-04:00" -> "08:30" */
export function localTime(isoWithOffset: string): string {
  return isoWithOffset.slice(11, 16)
}

/** Minutes after local midnight -> "06:30". 1440 is shown as "24:00", the end of the day. */
export function formatClock(minutesOfDay: number): string {
  const hours = String(Math.floor(minutesOfDay / MINUTES_PER_HOUR)).padStart(2, '0')
  const minutes = String(minutesOfDay % MINUTES_PER_HOUR).padStart(2, '0')
  return `${hours}:${minutes}`
}

/** "2024-03-15T08:30:00-04:00" -> "2024-03-15" */
export function localDate(isoWithOffset: string): string {
  return isoWithOffset.slice(0, 10)
}

function dateOnlyToUtcMs(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/**
 * Whole calendar days from one local date to another: how many times the date on the wall changes,
 * not elapsed time. Sydney 09:00 Mar 15 -> Los Angeles 06:00 Mar 15 is 0, despite 15 hours of flying.
 */
export function calendarDaysBetween(fromIso: string, toIso: string): number {
  return Math.round((dateOnlyToUtcMs(localDate(toIso)) - dateOnlyToUtcMs(localDate(fromIso))) / MS_PER_DAY)
}

/** 1 -> "+1", -1 -> "−1", 0 -> "" */
export function dayOffsetLabel(days: number): string {
  if (days === 0) return ''
  return days > 0 ? `+${days}` : `−${Math.abs(days)}`
}

const longDateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** "2024-03-15" (or a full timestamp) -> "Fri, Mar 15, 2024", independent of the browser's zone. */
export function formatDate(iso: string): string {
  return longDateFormat.format(new Date(dateOnlyToUtcMs(localDate(iso))))
}

/**
 * The dataset identifies aircraft by short codes (A320, B737). Spell out the manufacturer the way
 * each one names its planes: "Airbus A320", but "Boeing 737" without the B. A code that does not
 * follow either pattern is shown unchanged rather than guessed at.
 */
export function aircraftName(code: string): string {
  const model = code.trim().toUpperCase()
  if (/^A\d{3}$/.test(model)) return `Airbus ${model}`
  if (/^B\d{3}$/.test(model)) return `Boeing ${model.slice(1)}`
  return code
}

export function stopsLabel(stops: number): string {
  if (stops === 0) return 'Direct'
  return stops === 1 ? '1 stop' : `${stops} stops`
}

const shortDateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Compact range for tight spaces: "Mar 15 – 16, 2024", "Mar 30 – Apr 2, 2024", "Mar 15, 2024". */
export function formatDateRange(firstIso: string, lastIso: string): string {
  const first = new Date(dateOnlyToUtcMs(firstIso))
  const last = new Date(dateOnlyToUtcMs(lastIso))
  const year = last.getUTCFullYear()
  if (firstIso === lastIso) return `${shortDateFormat.format(first)}, ${year}`
  if (first.getUTCFullYear() !== year) {
    return `${shortDateFormat.format(first)}, ${first.getUTCFullYear()} \u2013 ${shortDateFormat.format(last)}, ${year}`
  }
  const end = first.getUTCMonth() === last.getUTCMonth() ? String(last.getUTCDate()) : shortDateFormat.format(last)
  return `${shortDateFormat.format(first)} \u2013 ${end}, ${year}`
}
