import { found, isoOf, mockCall, writeAudit } from '../../../mock/db'
import { admittedOf, gatesOpenAt, salesOf, titleOf, usedIn } from '../../../mock/matchDesk'
import { GATES_OPEN_HOURS } from '../../../mock/rules'
import { layoutOf } from '../../../mock/stadiumDesk'
import type { CheckInOutcome, GateApi } from './types'

export const mock: GateApi = {
  checkIn: ({ code, matchId }) =>
    mockCall('staff', (db, actor) => {
      const wanted = code.trim().toUpperCase()
      const order = db.orders.all().find((o) => o.tickets.some((t) => t.code === wanted))
      const ticket = order?.tickets.find((t) => t.code === wanted)
      const match = order && db.matches.get(order.matchId)
      if (!order || !ticket || !match) return { result: 'invalid', ticket: null, usedAt: null } as const
      const outcome = (): CheckInOutcome => {
        if (ticket.status === 'cancelled') return 'cancelled'
        if (matchId && matchId !== match.id) return 'wrongMatch'
        if (ticket.status === 'used') return 'alreadyUsed'
        return Date.now() < gatesOpenAt(match, GATES_OPEN_HOURS) ? 'notYetOpen' : 'admitted'
      }
      const result = outcome()
      const usedAt = result === 'admitted' ? isoOf(Date.now()) : ticket.usedAt
      if (result === 'admitted') {
        db.orders.put({ ...order, tickets: order.tickets.map((t) => (t === ticket ? { ...t, status: 'used', usedAt } : t)) })
      }
      writeAudit(db, actor, 'ticket.checkIn', { kind: 'ticket', id: ticket.id, code: ticket.code })
      const { categories } = layoutOf(db, match)
      const category = categories.find((c) => c.id === ticket.seat.categoryId) ?? categories[0]
      return {
        result,
        ticket: {
          code: ticket.code,
          block: ticket.seat.block,
          row: ticket.seat.row,
          number: ticket.seat.number,
          category: category.name,
          match: titleOf(match),
          kickoffAt: isoOf(match.kickoff),
        },
        usedAt,
      }
    }),

  stats: (matchId, signal) =>
    mockCall('staff', (db) => {
      const match = found(db.matches.get(matchId))
      // Whoever went in is inside, also after their order was cancelled.
      const left = db.orders.all().filter((o) => o.matchId === matchId && o.status === 'cancelled')
      const inside = left.reduce((n, o) => n + usedIn(o), 0)
      return { admitted: admittedOf(db, match) + inside, total: salesOf(db, match).reduce((n, c) => n + c.sold, inside) }
    }, signal),
}
