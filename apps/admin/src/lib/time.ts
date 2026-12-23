/**
 * Calendar arithmetic in the time zone of the place, never of the device.
 * Dates are `YYYY-MM-DD` keys, times of day are minutes since local midnight, instants are
 * epoch milliseconds. A date and a time are always converted together, so days of 23 or 25
 * hours come out right.
 */
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY_MINUTES = 24 * 60

const zoneFormats = new Map<string, Intl.DateTimeFormat>()

function zoneFormat(timeZone: string): Intl.DateTimeFormat {
  let format = zoneFormats.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    zoneFormats.set(timeZone, format)
  }
  return format
}

/** The place's wall clock at an instant, as if it were UTC. */
function wallClock(instant: number, timeZone: string): number {
  const values: Record<string, number> = {}
  for (const part of zoneFormat(timeZone).formatToParts(instant)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value)
  }
  return Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second)
}

function offsetAt(instant: number, timeZone: string): number {
  return wallClock(instant, timeZone) - Math.floor(instant / 1000) * 1000
}

export function dateToUtc(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

function keyOfUtc(utc: number): string {
  return new Date(utc).toISOString().slice(0, 10)
}

/**
 * The instant at which the place's clocks show a time. `minutes` may pass 24:00. A time
 * skipped in spring moves on with the clocks; one that happens twice means the first.
 */
export function toInstant(date: string, minutes: number, timeZone: string): number {
  const wall = dateToUtc(date) + minutes * MINUTE
  const before = offsetAt(wall - 24 * HOUR, timeZone)
  const after = offsetAt(wall + 24 * HOUR, timeZone)
  if (before === after) return wall - before
  const candidates = [wall - before, wall - after].filter((t) => wallClock(t, timeZone) === wall)
  return candidates.length > 0 ? Math.min(...candidates) : wall - before
}

/** An instant the way the API writes it. */
export function isoSeconds(instant: number): string {
  return new Date(instant).toISOString().replace('.000Z', 'Z')
}

export function localDate(instant: number, timeZone: string): string {
  return keyOfUtc(wallClock(instant, timeZone))
}

export function localMinutes(instant: number, timeZone: string): number {
  const wall = new Date(wallClock(instant, timeZone))
  return wall.getUTCHours() * 60 + wall.getUTCMinutes()
}

export function parseTime(text: string): number {
  const [hours, minutes] = text.split(':').map(Number)
  return hours * 60 + minutes
}

/** Minutes to `HH:mm`; 1440 stays "24:00" when it means the end of a day. */
export function timeText(minutes: number, endOfDay = false): string {
  const value = endOfDay && minutes === DAY_MINUTES ? minutes : minutes % DAY_MINUTES
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
}

export function addDays(date: string, days: number): string {
  return keyOfUtc(dateToUtc(date) + days * 24 * HOUR)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dateToUtc(to) - dateToUtc(from)) / (24 * HOUR))
}

/** 0 = Sunday, as in the contract. */
export function weekdayOf(date: string): number {
  return new Date(dateToUtc(date)).getUTCDay()
}

/** Weeks start on Saturday. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const

export function weekStart(date: string): string {
  return addDays(date, -((weekdayOf(date) + 1) % 7))
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function addMonths(month: string, count: number): string {
  const [year, index] = month.split('-').map(Number)
  return new Date(Date.UTC(year, index - 1 + count, 1)).toISOString().slice(0, 7)
}

/** The same day of another month, or that month's last day. */
export function shiftMonth(date: string, count: number): string {
  const month = addMonths(monthOf(date), count)
  const last = addDays(`${addMonths(month, 1)}-01`, -1)
  const wanted = `${month}-${date.slice(8)}`
  return wanted > last ? last : wanted
}

/** Whole weeks (Saturday first) that cover a month; days of other months are included. */
export function monthWeeks(month: string): string[][] {
  const first = weekStart(`${month}-01`)
  const last = addDays(`${addMonths(month, 1)}-01`, -1)
  const weeks: string[][] = []
  for (let start = first; start <= last; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)))
  }
  return weeks
}

export function isDateKey(value: string | null | undefined): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dateToUtc(value)) && keyOfUtc(dateToUtc(value)) === value
}

/** The zone every seeded place is in; used before the first response names the real one. */
export const DEFAULT_ZONE = 'Africa/Cairo'
