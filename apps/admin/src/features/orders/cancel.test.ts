import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { dictionaries } from '../../i18n'
import { newRequestId } from '../../lib/api/client'
import { database, resetDatabase } from '../../mock/db'
import { usedIn } from '../../mock/matchDesk'
import type { StoredOrder } from '../../mock/state'
import { mock as gate } from '../gate/api/mock'
import { mock as orders } from './api/mock'

beforeAll(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  })
  return () => vi.unstubAllGlobals()
})

/** An order of two whose match is still to come, with this many of its tickets used. */
function orderWith(used: number): StoredOrder {
  const db = database()
  const coming = new Set(db.matches.all().filter((m) => !m.cancelled && m.kickoff > Date.now()).map((m) => m.id))
  const order = db.orders.all().find((o) => o.status === 'confirmed' && o.tickets.length === 2 && usedIn(o) === 0 && coming.has(o.matchId))!
  const tickets = order.tickets.map((t, i) => (i < used ? { ...t, status: 'used' as const, usedAt: '2026-12-24T17:00:00Z' } : t))
  return db.orders.put({ ...order, tickets })
}

const cancel = (order: StoredOrder, more: { acknowledgeUsed?: boolean; requestId?: string } = {}) =>
  orders.cancel(order.id, { reason: 'Match called off', version: order.version, requestId: newRequestId(), ...more })

describe('cancelling an order', () => {
  beforeEach(() => {
    resetDatabase()
    const db = database()
    db.session = { staffId: db.staff.all().find((s) => s.role === 'staff' && s.active && !s.mustChangePassword)!.id, step: 'complete' }
  })

  it('is refused while tickets were used and nobody said they know', async () => {
    const order = orderWith(1)
    expect((await orders.get(order.id)).usedTickets).toBe(1)
    const requestId = newRequestId()
    await expect(cancel(order, { requestId })).rejects.toMatchObject({ status: 409, code: 'tickets_used', params: { used: 1 } })
    await expect(cancel(order, { acknowledgeUsed: false })).rejects.toMatchObject({ code: 'tickets_used' })
    expect(await orders.get(order.id)).toMatchObject({ status: 'confirmed', version: order.version })
    // A refusal does not use the request up.
    expect(await cancel(order, { requestId, acknowledgeUsed: true })).toMatchObject({ status: 'cancelled', usedTickets: 1 })
  })

  it('needs nothing more when no ticket was used', async () => {
    expect(await cancel(orderWith(0))).toMatchObject({ status: 'cancelled', usedTickets: 0 })
  })

  it('leaves whoever went in counted at the gate, in both numbers', async () => {
    const order = orderWith(1)
    const before = await gate.stats(order.matchId)
    await cancel(order, { acknowledgeUsed: true })
    // The seat that was never used is no longer expected.
    expect(await gate.stats(order.matchId)).toEqual({ admitted: before.admitted, total: before.total - 1 })
    const { summary } = database().audit.all().find((entry) => entry.action === 'ticketOrder.cancel' && entry.subject.id === order.id)!
    expect(summary).toMatch(/^2 seats, \d+\.\d\d SAR, 1 ticket already used$/)
  })
})

const sentences = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(sentences))

// No payment provider is connected, so no text of the orders or the gate may say that money moved.
it.each([
  ['ar', /تجريب|خيالي|دُفع|يُدفع|خُصم|أُعيد|سيُعاد|يُعاد/],
  ['en', /\b(demo|sample|fictional|paid|charged|refund(ed)?|gets? .* back)\b/i],
] as const)('the %s texts speak of cancelling, not of money that moved', (lang, wrong) => {
  const { orders: words, gate: gateWords } = dictionaries[lang]
  expect(sentences([words, gateWords]).filter((text) => wrong.test(text))).toEqual([])
})
