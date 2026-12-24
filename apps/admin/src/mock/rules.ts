import { toE164 } from '@maq3ad/controls/phone'
import { BOOK_AHEAD_DAYS, MAX_SLOTS } from './limits'
import type { OpeningHours, SlotPrice } from '../features/pitches/api/types'
import { spanOf } from '../features/pitches/hours'
import type { Contact } from '../lib/contract'
import { latinDigits } from '../lib/format'
import { addDays, localDate, localMinutes, MINUTE, timeText, toInstant, weekdayOf } from '../lib/time'

export { isPeak, spanOf } from '../features/pitches/hours'

/** The booking rules of the server, as far as the panel can notice them. */
export const FEE_PERCENT = 5
export const SLOT_MINUTES = 60
export const GATES_OPEN_HOURS = 3
export const MATCH_MINUTES = 120

export type Interval = { start: number; end: number }

export function priceOf(priceMinor: number, feePercent = FEE_PERCENT): SlotPrice {
  const feeMinor = Math.floor((priceMinor * feePercent + 50) / 100)
  return { priceMinor, feeMinor, totalMinor: priceMinor + feeMinor }
}

export function windowOf(date: string, hours: OpeningHours[], timeZone: string): Interval | null {
  const day = hours.find((h) => h.weekday === weekdayOf(date))
  if (!day) return null
  const { opens, closes } = spanOf(day)
  return { start: toInstant(date, opens, timeZone), end: toInstant(date, closes, timeZone) }
}

export const overlaps = (a: Interval, b: Interval): boolean => a.start < b.end && b.start < a.end

export type StartProblem =
  | 'too_many_slots'
  | 'slot_in_past'
  | 'too_far_ahead'
  | 'outside_opening_hours'
  | 'invalid_slot_start'

/** Why a run of consecutive slots cannot be booked, or null. */
export function startProblem(
  start: number,
  slots: number,
  hours: OpeningHours[],
  timeZone: string,
  now: number,
): StartProblem | null {
  if (slots > MAX_SLOTS) return 'too_many_slots'
  if (start <= now) return 'slot_in_past'
  const date = localDate(start, timeZone)
  if (date > addDays(localDate(now, timeZone), BOOK_AHEAD_DAYS)) return 'too_far_ahead'
  const end = start + slots * SLOT_MINUTES * MINUTE
  const window = [addDays(date, -1), date]
    .map((day) => windowOf(day, hours, timeZone))
    .find((w) => w !== null && start >= w.start && end <= w.end)
  if (!window) return 'outside_opening_hours'
  return (start - window.start) % (SLOT_MINUTES * MINUTE) === 0 ? null : 'invalid_slot_start'
}

export function percentOf(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.round(Math.min(1, Math.max(0, part / whole)) * 100)
}

/**
 * A number is found whole or by exactly its last four digits, which lists show anyway. Any other
 * part would confirm guesses, digit by digit, of what only an audited call may reveal.
 */
export function phoneMatches(phone: string | null | undefined, typed: string): boolean {
  if (!phone) return false
  const ending = latinDigits(typed).trim()
  // Written locally, the server's search completes the numbers of Saudi Arabia (05…) and Egypt (01…).
  const whole = /^(\+|0)/.test(ending) ? toE164(ending, ending.startsWith('01') ? 'EG' : 'SA') : null
  if (whole) return phone === whole
  return /^\d{4}$/.test(ending) && phone.endsWith(ending)
}

/** What the server has against a name and a phone, by the fields of the request. */
export function contactProblems(contact: Contact, path = ''): { field: string; code: string; message: string }[] {
  return [
    ...(contact.name.trim() ? [] : [{ field: `${path}name`, code: 'required', message: '' }]),
    ...(/^\+[1-9]\d{7,14}$/.test(contact.phone) ? [] : [{ field: `${path}phone`, code: 'invalid_phone', message: '' }]),
  ]
}

/** How the server's audit log writes a time on a pitch and an amount. They are not translated. */
export function spanNote(slug: string, start: number, end: number, timeZone: string): string {
  const time = (at: number) => timeText(localMinutes(at, timeZone))
  const [from, to] = [localDate(start, timeZone), localDate(end, timeZone)]
  return `${slug} ${from} ${time(start)} to ${to === from ? '' : `${to} `}${time(end)}`
}
export const amountNote = (minor: number) => `${(minor / 100).toFixed(2)} SAR`

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length < 8 ? '••• •••' : `••• ••• ${digits.slice(-4)}`
}

export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  return `${at > 1 ? email[0] : ''}•••${email.slice(at)}`
}
