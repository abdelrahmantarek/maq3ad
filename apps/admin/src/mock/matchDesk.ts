import type { PanelMatch, SalesStatus } from '../features/matches/api/types'
import type { PanelTicketOrder, PanelTicketOrderDetail } from '../features/orders/api/types'
import type { Localized } from '../lib/contract'
import { HOUR, MINUTE } from '../lib/time'
import { competitions, teams } from './catalogue'
import { isoOf, type MockDb } from './db'
import { GATES_OPEN_HOURS, maskPhone, MATCH_MINUTES, priceOf } from './rules'
import { layoutOf, stadiumRef } from './stadiumDesk'
import type { StoredMatch, StoredOrder } from './state'

const byId = <T extends { id: string | number }>(items: T[], id: T['id']): T => items.find((i) => i.id === id) ?? items[0]

export function titleOf(match: StoredMatch): Localized {
  const home = byId(teams, match.homeId)
  const away = byId(teams, match.awayId)
  return { ar: `${home.name.ar} × ${away.name.ar}`, en: `${home.name.en} v ${away.name.en}` }
}

export function settleOrders(db: MockDb): void {
  const now = Date.now()
  for (const order of db.orders.all()) {
    if (order.status !== 'pendingPayment' || order.deadline === null || order.deadline > now) continue
    db.orders.put({
      ...order,
      status: 'expired',
      deadline: null,
      payment: order.payment && { ...order.payment, status: 'cancelled' },
      version: order.version + 1,
      history: [
        ...order.history,
        { at: isoOf(now), from: 'pendingPayment', to: 'expired', actor: 'system', actorName: null, reason: null },
      ],
    })
  }
}

export type CategorySales = { categoryId: number; name: Localized; color: string; seats: number; sold: number; held: number; revenueMinor: number; priceMinor: number }

/** Seats and money of a match: the seeded crowd plus the orders kept one by one. */
export function salesOf(db: MockDb, match: StoredMatch): CategorySales[] {
  const orders = db.orders.all().filter((o) => o.matchId === match.id && o.status === 'confirmed')
  const { categories } = layoutOf(db, match)
  return match.prices.map((price) => {
    const category = byId(categories, price.categoryId)
    const lines = orders.flatMap((o) => o.seatLines).filter((l) => l.categoryId === price.categoryId)
    const seeded = match.cancelled ? 0 : Math.min(price.seededSold, category.seats - lines.length)
    const held = match.cancelled ? 0 : Math.min(price.held, category.seats - lines.length - seeded)
    return {
      categoryId: category.id,
      name: category.name,
      color: category.color,
      seats: category.seats,
      sold: seeded + lines.length,
      held,
      revenueMinor: seeded * priceOf(price.soldAtMinor).totalMinor + lines.reduce((sum, l) => sum + l.totalMinor, 0),
      priceMinor: price.priceMinor,
    }
  })
}

export function statusOf(match: StoredMatch, seatsLeft: number, now: number): SalesStatus {
  if (match.cancelled) return 'cancelled'
  if (now >= match.kickoff + MATCH_MINUTES * MINUTE) return 'finished'
  if (now >= match.salesClose || match.salesPaused) return 'closed'
  if (now < match.salesOpen) return 'scheduled'
  return seatsLeft === 0 ? 'soldOut' : 'onSale'
}

const sum = (items: number[]) => items.reduce((a, b) => a + b, 0)

export function toPanelMatch(db: MockDb, match: StoredMatch): PanelMatch {
  const sales = salesOf(db, match)
  const left = sum(sales.map((s) => s.seats - s.sold - s.held))
  const status = statusOf(match, left, Date.now())
  const onSale = status === 'onSale'
  const categories = sales.map((s) => ({
    id: s.categoryId,
    name: s.name,
    color: s.color,
    ...priceOf(s.priceMinor),
    seatsLeft: s.seats - s.sold - s.held,
  }))
  const available = categories.filter((c) => c.seatsLeft > 0).map((c) => c.totalMinor)
  return {
    id: match.id,
    slug: match.slug,
    competition: byId(competitions, match.competitionId),
    round: match.round,
    home: byId(teams, match.homeId),
    away: byId(teams, match.awayId),
    stadium: stadiumRef(db, match.stadiumId),
    layoutVersion: match.layoutVersion,
    kickoffAt: isoOf(match.kickoff),
    salesStatus: status,
    salesOpenAt: isoOf(match.salesOpen),
    salesCloseAt: isoOf(match.salesClose),
    fromTotalMinor: onSale && available.length > 0 ? Math.min(...available) : null,
    seatsLeft: onSale ? left : null,
    currency: 'SAR',
    categories,
    salesPaused: match.salesPaused,
    sold: sum(sales.map((s) => s.sold)),
    held: sum(sales.map((s) => s.held)),
    revenueMinor: sum(sales.map((s) => s.revenueMinor)),
    version: match.version,
  }
}

export function toOrder(db: MockDb, order: StoredOrder): PanelTicketOrder {
  const match = db.matches.get(order.matchId) as StoredMatch
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    match: { id: match.id, slug: match.slug, title: titleOf(match), kickoffAt: isoOf(match.kickoff) },
    seats: order.seatLines.length,
    totalMinor: order.pricing.totalMinor,
    customer: order.person && { id: order.person.id, name: order.person.name, phoneMasked: maskPhone(order.person.phone) },
    createdAt: isoOf(order.createdAt),
    version: order.version,
  }
}

export function toOrderDetail(db: MockDb, order: StoredOrder): PanelTicketOrderDetail {
  return {
    ...toOrder(db, order),
    seatLines: order.seatLines,
    pricing: order.pricing,
    payment: order.payment,
    refundableMinor: order.status === 'confirmed' && order.payment?.status === 'succeeded' ? order.pricing.totalMinor : 0,
    refundedMinor: order.refundedMinor,
    usedTickets: usedIn(order),
    tickets: order.tickets,
    history: order.history,
  }
}

/** Tickets that let somebody in: cancelling an order does not undo that. */
export const usedIn = (order: StoredOrder): number => order.tickets.filter((t) => t.usedAt !== null).length

/** Cancels one order the way the server does: whole refund, tickets void. */
export function cancelOrder(db: MockDb, order: StoredOrder, actorName: string, reason: string): StoredOrder {
  const paid = order.payment?.status === 'succeeded'
  return db.orders.put({
    ...order,
    status: 'cancelled',
    deadline: null,
    payment: order.payment && { ...order.payment, status: paid ? 'refunded' : 'cancelled' },
    refundedMinor: paid ? order.pricing.totalMinor : null,
    tickets: order.tickets.map((t) => ({ ...t, status: 'cancelled' })),
    version: order.version + 1,
    history: [...order.history, { at: isoOf(Date.now()), from: order.status, to: 'cancelled', actor: 'staff', actorName, reason }],
  })
}

/** Tickets already through the gate: those scanned here plus a fixed share of the seeded crowd. */
export function admittedOf(db: MockDb, match: StoredMatch): number {
  const used = db.orders.all().flatMap((o) => (o.matchId === match.id ? o.tickets : [])).filter((t) => t.status === 'used').length
  const now = Date.now()
  const share = match.kickoff < now ? 0.91 : gatesOpenAt(match, GATES_OPEN_HOURS) <= now ? 0.34 : 0
  return used + Math.round(match.prices.reduce((n, p) => n + p.seededSold, 0) * share)
}

export const gatesOpenAt = (match: StoredMatch, hours: number): number => match.kickoff - hours * HOUR
