import { newRequestId } from '../../../lib/api/client'
import { latinDigits } from '../../../lib/format'
import { HOUR } from '../../../lib/time'
import { checkVersion, fail, found, mockCall, once, pageOf, staffStep, writeAudit, type MockDb } from '../../../mock/db'
import { reference } from '../../../mock/hash'
import { clashes, dateOf, isBlocked, settle, toBooking, toEvent } from '../../../mock/pitchDesk'
import { isPeak, priceOf, startProblem } from '../../../mock/rules'
import { payment, pricingOf } from '../../../mock/seed'
import type { StoredBooking, StoredPitch, StoredStaff } from '../../../mock/state'
import type { BookingsApi, PitchBookingStatus } from './types'

const subject = (b: StoredBooking) => ({ kind: 'pitchBooking', id: b.id, code: b.code })

function open(db: MockDb, id: string): StoredBooking {
  settle(db)
  return found(db.bookings.get(id))
}

/** The one gate every new time passes through, whoever asks. */
function checkTime(db: MockDb, pitch: StoredPitch, start: number, slots: number, except?: string): void {
  if (!pitch.active) fail(409, 'pitch_inactive')
  const problem = startProblem(start, slots, pitch.openingHours, pitch.facility.timeZone, Date.now())
  if (problem) fail(422, problem, problem === 'too_many_slots' ? { max: 4 } : undefined)
  const span = { start, end: start + slots * HOUR }
  if (clashes(db, pitch.id, span, except).length > 0 || isBlocked(db, pitch.id, span)) fail(409, 'slot_unavailable')
}

function transition(
  id: string,
  version: number,
  action: string,
  change: (b: StoredBooking, db: MockDb, actor: StoredStaff) => Partial<StoredBooking>,
) {
  return mockCall('staff', (db, actor) => {
    const booking = open(db, id)
    checkVersion(booking.version, version)
    const updated = db.bookings.put({ ...booking, ...change(booking, db, actor), version: booking.version + 1 })
    writeAudit(db, actor, action, subject(updated))
    return toBooking(db, updated)
  })
}

const attended = (id: string, version: number, to: PitchBookingStatus, action: string) =>
  transition(id, version, action, (b, _db, actor) => {
    if (b.status !== 'confirmed' || b.start > Date.now()) fail(409, 'invalid_transition')
    return { status: to, history: [...b.history, staffStep(actor, b.status, to)] }
  })

export const mock: BookingsApi = {
  search: (input, signal) =>
    mockCall('staff', (db) => {
      settle(db)
      const text = latinDigits(input.q ?? '').trim().toLowerCase()
      const digits = text.replace(/\D/g, '')
      const zone = 'Africa/Cairo'
      const items = db.bookings.all().filter((b) => {
        if (input.status?.length && !input.status.includes(b.status)) return false
        if (input.pitchId && b.pitchId !== input.pitchId) return false
        if (input.from && dateOf(b, zone) < input.from) return false
        if (input.to && dateOf(b, zone) > input.to) return false
        if (!text) return true
        return (
          b.code.toLowerCase().includes(text) ||
          (b.person?.name.toLowerCase().includes(text) ?? false) ||
          (digits.length >= 4 && (b.person?.phone.includes(digits.replace(/^0/, '')) ?? false))
        )
      })
      return pageOf(items.sort((a, b) => b.start - a.start).map(toEvent), input.page, input.pageSize)
    }, signal),

  get: (id, signal) => mockCall('staff', (db) => toBooking(db, open(db, id)), signal),

  create: ({ requestId, ...input }) =>
    mockCall('staff', (db, actor) =>
      once(db, requestId, input, () => {
        settle(db)
        const pitch = found(db.pitches.get(input.pitchId))
        const errors = [
          ...(input.customer.name.trim() ? [] : [{ field: 'customer.name', code: 'required', message: '' }]),
          ...(/^\+[1-9]\d{7,14}$/.test(input.customer.phone) ? [] : [{ field: 'customer.phone', code: 'invalid_phone', message: '' }]),
        ]
        if (errors.length > 0 || !input.informedOfPolicies) fail(400, 'validation_failed', undefined, errors)
        const start = Date.parse(input.startsAt)
        checkTime(db, pitch, start, input.slots)
        const now = Date.now()
        const lines = Array.from({ length: input.slots }, (_, i) =>
          priceOf(isPeak(start + i * HOUR, pitch.peakRules, pitch.facility.timeZone) ? pitch.peakPriceMinor : pitch.priceMinor),
        )
        const pricing = pricingOf(lines)
        const id = newRequestId()
        const booking = db.bookings.put({
          id,
          code: reference('ML', id),
          pitchId: pitch.id,
          start,
          end: start + input.slots * HOUR,
          slots: input.slots,
          status: 'confirmed',
          source: 'panel',
          person: { id: null, name: input.customer.name.trim(), phone: input.customer.phone },
          pricing,
          players: null,
          payment: input.paid ? payment(id, pricing.totalMinor, 'succeeded', 'onSite') : null,
          deadline: null,
          note: input.note?.trim() || null,
          refundedMinor: null,
          createdAt: now,
          confirmedAt: now,
          cancelledAt: null,
          history: [staffStep<PitchBookingStatus | null>(actor, null, 'confirmed') as StoredBooking['history'][number]],
          version: 1,
        })
        writeAudit(db, actor, 'pitchBooking.create', subject(booking))
        return toBooking(db, booking)
      }),
    ),

  move: (id, { requestId, ...input }) =>
    mockCall('staff', (db, actor) =>
      once(db, requestId, { id, ...input }, () => {
        const booking = open(db, id)
        checkVersion(booking.version, input.version)
        if (!input.reason.trim()) fail(400, 'validation_failed')
        if (booking.status !== 'confirmed' || booking.start <= Date.now()) fail(409, 'invalid_transition')
        const pitch = found(db.pitches.get(input.pitchId ?? booking.pitchId))
        const start = Date.parse(input.startsAt)
        checkTime(db, pitch, start, booking.slots, id)
        const updated = db.bookings.put({
          ...booking,
          pitchId: pitch.id,
          start,
          end: start + booking.slots * HOUR,
          version: booking.version + 1,
          history: [...booking.history, staffStep(actor, booking.status, booking.status, input.reason)],
        })
        writeAudit(db, actor, 'pitchBooking.move', subject(updated), input.reason)
        return toBooking(db, updated)
      }),
    ),

  cancel: (id, { requestId, ...input }) =>
    mockCall('staff', (db, actor) =>
      once(db, requestId, { id, ...input }, () => {
        const booking = open(db, id)
        checkVersion(booking.version, input.version)
        if (!input.reason.trim()) fail(400, 'validation_failed')
        if (!['held', 'pendingPayment', 'confirmed'].includes(booking.status)) fail(409, 'booking_not_cancellable')
        const paid = booking.payment?.status === 'succeeded'
        const updated = db.bookings.put({
          ...booking,
          status: 'cancelled',
          deadline: null,
          cancelledAt: Date.now(),
          payment: booking.payment && { ...booking.payment, status: paid ? 'refunded' : 'cancelled' },
          refundedMinor: paid ? booking.pricing.totalMinor : null,
          version: booking.version + 1,
          history: [...booking.history, staffStep<PitchBookingStatus>(actor, booking.status, 'cancelled', input.reason)],
        })
        writeAudit(db, actor, 'pitchBooking.cancel', subject(updated), input.reason)
        return toBooking(db, updated)
      }),
    ),

  markPaid: (id, version) =>
    transition(id, version, 'pitchBooking.markPaid', (b) => {
      if (!['confirmed', 'completed'].includes(b.status) || b.payment?.status === 'succeeded') fail(409, 'booking_not_payable')
      return { payment: payment(b.id, b.pricing.totalMinor, 'succeeded', 'onSite') }
    }),

  complete: (id, version) => attended(id, version, 'completed', 'pitchBooking.complete'),
  noShow: (id, version) => attended(id, version, 'noShow', 'pitchBooking.noShow'),

  revealPhone: (id) =>
    mockCall('staff', (db, actor) => {
      const booking = open(db, id)
      const phone = booking.person?.phone
      if (!phone) fail(404, 'not_found')
      writeAudit(db, actor, 'pitchBooking.revealPhone', subject(booking))
      return { phone }
    }),
}
