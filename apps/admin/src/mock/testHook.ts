import { newRequestId } from '../lib/api/client'
import type { PitchBookingStatus } from '../features/bookings/api/types'
import { HOUR } from '../lib/time'
import { callsInFlight, database, failNextWrite, isoOf, resetDatabase } from './db'
import { reference } from './hash'
import { priceOf } from './rules'
import type { StoredBooking } from './state'

/** What end-to-end tests use to act as someone else: another desk, the site, or a broken network. */
const hook = {
  /** The seed as it stands: ids and codes to look for. */
  read: () => {
    const db = database()
    return {
      pitches: db.pitches.all(),
      bookings: db.bookings.all().map(({ id, code, pitchId, status, start, end, slots, version, person, payment }) => ({
        id, code, pitchId, status, start, end, slots, version, paid: payment?.status === 'succeeded',
        contact: !person ? 'none' : person.id === null ? 'guest' : 'account',
      })),
      stadiums: db.stadiums.all(),
      matches: db.matches.all().map(({ id, kickoff, cancelled, stadiumId, layoutVersion }) => ({ id, kickoff, cancelled, stadiumId, layoutVersion })),
      tickets: db.orders.all().flatMap((o) => o.tickets.map((t) => ({ code: t.code, status: t.status, matchId: o.matchId, order: o.code, orderMinor: o.pricing.totalMinor }))),
      audit: db.audit.all().map(({ action, summary }) => ({ action, summary })),
    }
  },
  /** A customer takes an hour on the site while the panel is open. */
  bookFromSite(pitchId: string, start: number, slots = 1): string {
    const db = database()
    const pitch = db.pitches.get(pitchId)
    if (!pitch) throw new Error('No such pitch')
    const id = newRequestId()
    const price = priceOf(pitch.priceMinor * slots)
    const status: PitchBookingStatus = 'confirmed'
    const booking: StoredBooking = {
      id,
      code: reference('ML', id),
      pitchId,
      status,
      source: 'online',
      start,
      end: start + slots * HOUR,
      slots,
      person: { id: null, name: 'Site Customer', phone: '+201000000000' },
      pricing: { subtotalMinor: price.priceMinor, feesMinor: price.feeMinor, totalMinor: price.totalMinor, currency: 'SAR' },
      players: null,
      payment: null,
      deadline: null,
      note: null,
      refundedMinor: null,
      createdAt: Date.now(),
      confirmedAt: Date.now(),
      cancelledAt: null,
      history: [],
      version: 1,
    }
    db.bookings.put(booking)
    return booking.code
  },
  /** Someone at another desk changes a booking, so its version moves on. */
  touchBooking(id: string): void {
    const db = database()
    const booking = db.bookings.get(id)
    if (booking) db.bookings.put({ ...booking, note: 'Changed elsewhere', version: booking.version + 1 })
  },
  /** The customer agrees on the site to the time staff moved their booking to. */
  acceptChange(id: string): void {
    const db = database()
    const booking = db.bookings.get(id)
    if (!booking) throw new Error('No such booking')
    const step = { at: new Date().toISOString(), from: booking.status, to: booking.status, actor: 'customer', actorName: null, reason: null, event: 'changeAccepted' } as const
    db.bookings.put({ ...booking, history: [...booking.history, step], version: booking.version + 1 })
  },
  /** The gate lets somebody in while another desk has their order open. */
  admit(code: string): void {
    const db = database()
    const order = db.orders.all().find((o) => o.tickets.some((t) => t.code === code))
    if (!order) throw new Error('No such ticket')
    const usedAt = isoOf(Date.now())
    db.orders.put({ ...order, tickets: order.tickets.map((t) => (t.code === code ? { ...t, status: 'used', usedAt } : t)) })
  },
  /** An account gets a temporary password while its owner is signed in. */
  handPassword(email: string): void {
    const db = database()
    const staff = db.staff.all().find((s) => s.email === email)
    if (staff) db.staff.put({ ...staff, mustChangePassword: true })
  },
  failNext: failNextWrite,
  callsInFlight,
  setDemo(on: boolean): void {
    const db = database()
    db.demo = on
    db.save()
  },
  reset: resetDatabase,
}

declare global {
  interface Window {
    __mqMock?: typeof hook
  }
}

window.__mqMock = hook
