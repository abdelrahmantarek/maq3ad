import { latinDigits } from '../../../lib/format'
import { checkVersion, fail, found, mockCall, once, pageOf, writeAudit } from '../../../mock/db'
import { cancelOrder, settleOrders, toOrder, toOrderDetail } from '../../../mock/matchDesk'
import type { StoredOrder } from '../../../mock/state'
import type { OrdersApi } from './types'

const subject = (o: StoredOrder) => ({ kind: 'ticketOrder', id: o.id, code: o.code })

export const mock: OrdersApi = {
  search: (input, signal) =>
    mockCall('staff', (db) => {
      settleOrders(db)
      const text = latinDigits(input.q ?? '').trim().toLowerCase()
      const digits = text.replace(/\D/g, '')
      const items = db.orders.all().filter((o) => {
        if (input.status?.length && !input.status.includes(o.status)) return false
        if (input.matchId && o.matchId !== input.matchId) return false
        if (!text) return true
        return (
          o.code.toLowerCase().includes(text) ||
          o.tickets.some((t) => t.code.toLowerCase().includes(text)) ||
          (o.person?.name.toLowerCase().includes(text) ?? false) ||
          (digits.length >= 4 && (o.person?.phone.includes(digits.replace(/^0/, '')) ?? false))
        )
      })
      return pageOf(items.sort((a, b) => b.createdAt - a.createdAt).map((o) => toOrder(db, o)), input.page, input.pageSize)
    }, signal),

  get: (id, signal) => mockCall('staff', (db) => toOrderDetail(db, found(db.orders.get(id))), signal),

  cancel: (id, { requestId, ...input }) =>
    mockCall('staff', (db, actor) =>
      once(db, requestId, { id, ...input }, () => {
        const order = found(db.orders.get(id))
        checkVersion(order.version, input.version)
        if (!input.reason.trim()) fail(400, 'validation_failed')
        if (order.status !== 'confirmed' && order.status !== 'pendingPayment') fail(409, 'order_not_cancellable')
        const updated = cancelOrder(db, order, actor.name, input.reason)
        writeAudit(db, actor, 'ticketOrder.cancel', subject(updated), input.reason)
        return toOrderDetail(db, updated)
      }),
    ),

  revealPhone: (id) =>
    mockCall('staff', (db, actor) => {
      const order = found(db.orders.get(id))
      const phone = order.person?.phone
      if (!phone) fail(404, 'not_found')
      writeAudit(db, actor, 'ticketOrder.revealPhone', subject(order))
      return { phone }
    }),
}
