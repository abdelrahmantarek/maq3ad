import { latinDigits } from '../../../lib/format'
import { fail, found, isoOf, isoOrNull, mockCall, pageOf, writeAudit, type MockDb } from '../../../mock/db'
import { cancelOrder, toOrder, toOrderDetail } from '../../../mock/matchDesk'
import { LIVE, toBooking, toEvent } from '../../../mock/pitchDesk'
import { maskEmail, maskPhone } from '../../../mock/rules'
import type { StoredCustomer } from '../../../mock/state'
import type { CustomersApi, PanelCustomer } from './types'

const bookingsOf = (db: MockDb, id: string) => db.bookings.all().filter((b) => b.person?.id === id).sort((a, b) => b.start - a.start)
const ordersOf = (db: MockDb, id: string) => db.orders.all().filter((o) => o.person?.id === id).sort((a, b) => b.createdAt - a.createdAt)
const subject = (id: string) => ({ kind: 'customer', id, code: null })

function view(db: MockDb, c: StoredCustomer): PanelCustomer {
  return {
    id: c.id,
    kind: c.kind,
    name: c.name,
    emailMasked: c.email && maskEmail(c.email),
    phoneMasked: c.phone && maskPhone(c.phone),
    createdAt: isoOf(c.createdAt),
    bookings: bookingsOf(db, c.id).length + ordersOf(db, c.id).length,
    lastActivityAt: isoOrNull(c.lastActivityAt),
  }
}

export const mock: CustomersApi = {
  search: (input, signal) =>
    mockCall('admin', (db) => {
      const text = latinDigits(input.q ?? '').trim().toLowerCase()
      const digits = text.replace(/\D/g, '').replace(/^0/, '')
      const items = db.customers
        .all()
        .filter(
          (c) =>
            !text ||
            (c.name?.toLowerCase().includes(text) ?? false) ||
            (c.email?.includes(text) ?? false) ||
            (digits.length >= 4 && (c.phone?.includes(digits) ?? false)),
        )
        .sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0))
      const page = pageOf(items, input.page, input.pageSize)
      return { ...page, items: page.items.map((c) => view(db, c)) }
    }, signal),

  get: (id, signal) =>
    mockCall('admin', (db, actor) => {
      const customer = found(db.customers.get(id))
      writeAudit(db, actor, 'customer.view', subject(id))
      return {
        ...view(db, customer),
        ticketOrders: ordersOf(db, id).map((o) => toOrder(db, o)),
        pitchBookings: bookingsOf(db, id).map(toEvent),
      }
    }, signal),

  reveal: (id) =>
    mockCall('admin', (db, actor) => {
      const { email, phone } = found(db.customers.get(id))
      writeAudit(db, actor, 'customer.reveal', subject(id))
      return { email, phone }
    }),

  export: (id) =>
    mockCall('admin', (db, actor) => {
      const customer = found(db.customers.get(id))
      writeAudit(db, actor, 'customer.export', subject(id))
      return {
        account: { ...customer, createdAt: isoOf(customer.createdAt), lastActivityAt: isoOrNull(customer.lastActivityAt) },
        consents: [],
        ticketOrders: ordersOf(db, id).map((o) => toOrderDetail(db, o)),
        pitchBookings: bookingsOf(db, id).map((b) => toBooking(db, b)),
      }
    }),

  erase: (id, reason) =>
    mockCall('admin', (db, actor) => {
      found(db.customers.get(id))
      if (!reason.trim()) fail(400, 'validation_failed')
      for (const order of ordersOf(db, id)) {
        const upcoming = order.status === 'confirmed' || order.status === 'pendingPayment'
        const last = upcoming ? cancelOrder(db, order, actor.name, '') : order
        db.orders.put({ ...last, person: null, history: last.history.map((h) => ({ ...h, reason: null })) })
      }
      for (const booking of bookingsOf(db, id)) {
        const live = LIVE.includes(booking.status)
        db.bookings.put({
          ...booking,
          person: null,
          note: null,
          status: live ? 'cancelled' : booking.status,
          cancelledAt: live ? Date.now() : booking.cancelledAt,
          history: booking.history.map((h) => ({ ...h, reason: null })),
          version: booking.version + 1,
        })
      }
      db.customers.remove(id)
      writeAudit(db, actor, 'customer.erase', subject(id))
    }),
}
