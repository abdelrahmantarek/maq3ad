import { newRequestId } from '../../../lib/api/client'
import { addDays, DEFAULT_ZONE, HOUR, localDate, localMinutes, timeText } from '../../../lib/time'
import { competitions, teams } from '../../../mock/catalogue'
import { checkVersion, fail, found, mockCall, once, pageOf, writeAudit, type MockDb } from '../../../mock/db'
import { chance } from '../../../mock/hash'
import { admittedOf, cancelOrder, salesOf, settleOrders, toPanelMatch } from '../../../mock/matchDesk'
import { amountNote } from '../../../mock/rules'
import { currentLayout, layoutOf, sellableSeats } from '../../../mock/stadiumDesk'
import type { StoredMatch } from '../../../mock/state'
import type { MatchesApi, MatchSales } from './types'

const subject = (id: string) => ({ kind: 'match', id, code: null })

const refuse = (field: string, code: string): never => fail(400, 'validation_failed', undefined, [{ field, code, message: '' }])
const kickoffInPast = () => refuse('kickoffAt', 'out_of_range')

/** A stadium has one pitch: two matches in it need two hours between their kick-offs. */
function keepApart(db: MockDb, stadiumId: string, kickoff: number, except?: string) {
  if (db.matches.all().some((m) => m.stadiumId === stadiumId && m.id !== except && !m.cancelled && Math.abs(m.kickoff - kickoff) < 2 * HOUR)) fail(409, 'stadium_busy')
}

/** Spreads the sold seats over the days on sale, more of them close to the match. */
function salesByDay(match: StoredMatch, sold: number, revenueMinor: number): MatchSales['byDay'] {
  const last = localDate(Math.min(Date.now(), match.salesClose), DEFAULT_ZONE)
  const first = localDate(match.salesOpen, DEFAULT_ZONE)
  const dates: string[] = []
  for (let date = first; date <= last && dates.length < 60; date = addDays(date, 1)) dates.push(date)
  const weights = dates.map((date, i) => (0.4 + chance(`${match.id}:${date}`)) * (1 + (2 * i) / dates.length))
  const whole = weights.reduce((a, b) => a + b, 0)
  let ticketsLeft = sold
  let moneyLeft = revenueMinor
  return dates.map((date, i) => {
    const final = i === dates.length - 1
    const tickets = final ? ticketsLeft : Math.floor((sold * weights[i]) / whole)
    const money = final ? moneyLeft : Math.floor((revenueMinor * weights[i]) / whole)
    ticketsLeft -= tickets
    moneyLeft -= money
    return { date, tickets, revenueMinor: money }
  })
}

export const mock: MatchesApi = {
  list: (q, signal) =>
    mockCall('staff', (db) => {
      settleOrders(db)
      const items = db.matches
        .all()
        .map((m) => toPanelMatch(db, m))
        .filter((m) => {
          const date = localDate(Date.parse(m.kickoffAt), m.stadium.timeZone)
          return (!q.status || m.salesStatus === q.status) && (!q.from || date >= q.from) && (!q.to || date <= q.to)
        })
        .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt))
      return pageOf(items, q.page, q.pageSize)
    }, signal),

  get: (id, signal) => mockCall('staff', (db) => toPanelMatch(db, found(db.matches.get(id))), signal),

  create: (input) =>
    mockCall('admin', (db, actor) => {
      if (input.homeTeamId === input.awayTeamId) refuse('awayTeamId', 'same_team')
      const kickoff = Date.parse(input.kickoffAt)
      if (kickoff <= Date.now()) kickoffInPast()
      const home = found(teams.find((t) => t.id === input.homeTeamId))
      const away = found(teams.find((t) => t.id === input.awayTeamId))
      const stadium = db.stadiums.get(input.stadiumId)
      if (!stadium?.active) return refuse('stadiumId', 'invalid')
      const { categories } = currentLayout(db, stadium)
      if (input.prices.length === 0 || input.prices.some((p) => !categories.some((c) => c.id === p.categoryId))) refuse('prices', 'invalid')
      keepApart(db, stadium.id, kickoff)
      const match = db.matches.put({
        id: newRequestId(),
        slug: `${home.slug}-v-${away.slug}-${localDate(kickoff, DEFAULT_ZONE)}`,
        stadiumId: stadium.id,
        layoutVersion: stadium.layoutVersion,
        competitionId: input.competitionId,
        round: input.round ?? null,
        homeId: home.id,
        awayId: away.id,
        kickoff,
        salesOpen: input.salesOpenAt ? Date.parse(input.salesOpenAt) : Date.now(),
        salesClose: input.salesCloseAt ? Date.parse(input.salesCloseAt) : kickoff - HOUR,
        salesPaused: false,
        cancelled: false,
        prices: input.prices.map((p) => ({ ...p, soldAtMinor: p.priceMinor, seededSold: 0, held: 0 })),
        version: 1,
      })
      writeAudit(db, actor, 'match.create', subject(match.id), `${localDate(kickoff, DEFAULT_ZONE)} ${timeText(localMinutes(kickoff, DEFAULT_ZONE))}`)
      return toPanelMatch(db, match)
    }),

  update: (id, changes) =>
    mockCall('admin', (db, actor) => {
      const match = found(db.matches.get(id))
      checkVersion(match.version, changes.version)
      if (match.cancelled) fail(409, 'match_not_editable')
      const kickoff = changes.kickoffAt ? Date.parse(changes.kickoffAt) : match.kickoff
      if (kickoff !== match.kickoff) {
        if (!changes.reason?.trim()) refuse('reason', 'required')
        if (kickoff <= Date.now()) kickoffInPast()
        keepApart(db, match.stadiumId, kickoff, id)
      }
      const updated = db.matches.put({
        ...match,
        kickoff,
        salesOpen: changes.salesOpenAt ? Date.parse(changes.salesOpenAt) : match.salesOpen,
        salesClose: changes.salesCloseAt ? Date.parse(changes.salesCloseAt) : match.salesClose + kickoff - match.kickoff,
        salesPaused: changes.salesPaused ?? match.salesPaused,
        prices: match.prices.map((p) => ({
          ...p,
          priceMinor: changes.prices?.find((c) => c.categoryId === p.categoryId)?.priceMinor ?? p.priceMinor,
        })),
        version: match.version + 1,
      })
      const action = kickoff !== match.kickoff ? 'match.reschedule' : changes.salesPaused !== undefined ? (changes.salesPaused ? 'match.pauseSales' : 'match.resumeSales') : 'match.update'
      writeAudit(db, actor, action, subject(id), Object.keys(changes).filter((key) => key !== 'version' && key !== 'reason').join('; '))
      return toPanelMatch(db, updated)
    }),

  cancel: (id, { requestId, ...input }) =>
    mockCall('admin', (db, actor) =>
      once(db, requestId, { id, ...input }, () => {
        const match = found(db.matches.get(id))
        checkVersion(match.version, input.version)
        if (match.cancelled || match.kickoff + 2 * HOUR < Date.now()) fail(409, 'match_not_editable')
        if (!input.reason.trim()) fail(400, 'validation_failed')
        const open = db.orders.all().filter((o) => o.matchId === id && (o.status === 'confirmed' || o.status === 'pendingPayment'))
        const refunded = open.reduce((sum, order) => sum + (cancelOrder(db, order, actor.name, input.reason).refundedMinor ?? 0), 0)
        const updated = db.matches.put({ ...match, cancelled: true, version: match.version + 1 })
        writeAudit(db, actor, 'match.cancel', subject(id), `${open.length} orders, ${amountNote(refunded)} refunded`)
        return toPanelMatch(db, updated)
      }),
    ),

  sales: (id, signal) =>
    mockCall('staff', (db) => {
      settleOrders(db)
      const match = found(db.matches.get(id))
      const categories = salesOf(db, match)
      const sold = categories.reduce((n, c) => n + c.sold, 0)
      const held = categories.reduce((n, c) => n + c.held, 0)
      const revenueMinor = categories.reduce((n, c) => n + c.revenueMinor, 0)
      const seatCount = sellableSeats(layoutOf(db, match))
      return {
        matchId: id,
        seatCount,
        sold,
        held,
        available: seatCount - sold - held,
        revenueMinor,
        checkedIn: admittedOf(db, match),
        byCategory: categories.map(({ categoryId, name, seats, sold: n, held: h, revenueMinor: r }) => ({
          categoryId, name, seats, sold: n, held: h, revenueMinor: r,
        })),
        byDay: salesByDay(match, sold, revenueMinor),
      }
    }, signal),

  teams: (signal) => mockCall('staff', () => teams, signal),
  competitions: (signal) => mockCall('staff', () => competitions, signal),
}
