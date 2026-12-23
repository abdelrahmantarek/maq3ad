import type { PanelBooking, PanelBookingEvent, PitchBookingStatus } from '../features/bookings/api/types'
import type { CalendarResource, PanelBlock } from '../features/calendar/api/types'
import type { PanelPitch } from '../features/pitches/api/types'
import { addDays, HOUR, localDate, toInstant, weekdayOf } from '../lib/time'
import { isoOf, isoOrNull, type MockDb } from './db'
import { ATTENDANCE_HOURS, BOOK_AHEAD_DAYS, MAX_SLOTS } from './limits'
import { overlaps, priceOf, type Interval } from './rules'
import type { StoredBooking, StoredPitch } from './state'
import { maskPhone, SLOT_MINUTES } from './rules'

/** Shared reads of the pitch side of the mock: views, expiry and overlap. */
export const LIVE: PitchBookingStatus[] = ['held', 'pendingPayment', 'confirmed']
export const SOLD: PitchBookingStatus[] = ['confirmed', 'completed', 'noShow']
export const ENDED: PitchBookingStatus[] = ['cancelled', 'expired']

/** What the server's worker does: unpaid bookings run out, finished ones are completed. */
export function settle(db: MockDb): void {
  const now = Date.now()
  for (const b of db.bookings.all()) {
    if ((b.status === 'held' || b.status === 'pendingPayment') && b.deadline !== null && b.deadline <= now) {
      db.bookings.put({
        ...b,
        status: 'expired',
        deadline: null,
        payment: b.payment && { ...b.payment, status: 'cancelled' },
        version: b.version + 1,
        history: [...b.history, { at: isoOf(now), from: b.status, to: 'expired', actor: 'system', actorName: null, reason: null }],
      })
    } else if (b.status === 'confirmed' && b.end <= now) {
      db.bookings.put({
        ...b,
        status: 'completed',
        version: b.version + 1,
        history: [...b.history, { at: isoOf(b.end), from: 'confirmed', to: 'completed', actor: 'system', actorName: null, reason: null }],
      })
    }
  }
}

/** Until when attendance can be recorded: once, by staff. A booking completed by itself still counts as open. */
export function attendanceUntil(b: StoredBooking): number | null {
  const until = b.end + ATTENDANCE_HOURS * HOUR
  const decided = b.history.some((entry) => entry.to === 'completed' && entry.actor === 'staff')
  const open = b.status === 'confirmed' ? b.start <= Date.now() : b.status === 'completed' && !decided
  return open && until > Date.now() ? until : null
}

export function toEvent(b: StoredBooking): PanelBookingEvent {
  return {
    id: b.id,
    code: b.code,
    pitchId: b.pitchId,
    startsAt: isoOf(b.start),
    endsAt: isoOf(b.end),
    slots: b.slots,
    status: b.status,
    source: b.source,
    customer: b.person && { id: b.person.id, name: b.person.name, phoneMasked: maskPhone(b.person.phone) },
    totalMinor: b.pricing.totalMinor,
    paid: b.payment?.status === 'succeeded',
    deadlineAt: isoOrNull(b.deadline),
    note: b.note,
    version: b.version,
  }
}

export function toBooking(db: MockDb, b: StoredBooking): PanelBooking {
  const pitch = db.pitches.get(b.pitchId) as StoredPitch
  return {
    ...toEvent(b),
    pitch: { id: pitch.id, name: pitch.name, facility: pitch.facility.name },
    timeZone: pitch.facility.timeZone,
    pricing: b.pricing,
    players: b.players,
    payment: b.payment,
    refundableMinor: b.payment?.status === 'succeeded' && b.status === 'confirmed' ? b.payment.amountMinor : 0,
    refundedMinor: b.refundedMinor,
    createdAt: isoOf(b.createdAt),
    confirmedAt: isoOrNull(b.confirmedAt),
    cancelledAt: isoOrNull(b.cancelledAt),
    attendanceOpenUntil: isoOrNull(attendanceUntil(b)),
    history: b.history,
  }
}

export const spanOfBlock = (b: PanelBlock): Interval => ({ start: Date.parse(b.startsAt), end: Date.parse(b.endsAt) })

/** Codes of live bookings that share time with an interval. */
export function clashes(db: MockDb, pitchId: string, span: Interval, except?: string): StoredBooking[] {
  return db.bookings
    .all()
    .filter((b) => b.pitchId === pitchId && b.id !== except && LIVE.includes(b.status) && overlaps(b, span))
}

export function isBlocked(db: MockDb, pitchId: string, span: Interval): boolean {
  return db.blocks.all().some((b) => b.pitchId === pitchId && overlaps(spanOfBlock(b), span))
}

export function toResource(pitch: StoredPitch, from: string, days: number): CalendarResource {
  return {
    pitchId: pitch.id,
    name: pitch.name,
    facility: pitch.facility.name,
    sport: pitch.sport,
    active: pitch.active,
    slotMinutes: SLOT_MINUTES,
    hours: Array.from({ length: days }, (_, i) => {
      const date = addDays(from, i)
      const day = pitch.openingHours.find((h) => h.weekday === weekdayOf(date))
      return { date, opens: day?.opens ?? null, closes: day?.closes ?? null }
    }),
  }
}

export function toPanelPitch(p: StoredPitch): PanelPitch {
  const { priceMinor, peakPriceMinor, ...rest } = p
  const offPeak = priceOf(priceMinor)
  const peak = priceOf(peakPriceMinor)
  return {
    ...rest,
    offPeak,
    peak,
    fromTotalMinor: Math.min(offPeak.totalMinor, peak.totalMinor),
    feeRatePercent: 5,
    currency: 'EGP',
    maxSlots: MAX_SLOTS,
    bookAheadDays: BOOK_AHEAD_DAYS,
  }
}

export function pitchesOf(db: MockDb, facilityId?: string | null, pitchId?: string | null): StoredPitch[] {
  return db.pitches.all().filter((p) => (!facilityId || p.facility.id === facilityId) && (!pitchId || p.id === pitchId))
}

/** The instants of a range of local dates, end exclusive. */
export function rangeOf(from: string, days: number, timeZone: string): Interval {
  return { start: toInstant(from, 0, timeZone), end: toInstant(addDays(from, days), 0, timeZone) }
}

export const dateOf = (b: StoredBooking, timeZone: string): string => localDate(b.start, timeZone)
