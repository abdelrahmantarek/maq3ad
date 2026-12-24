import type { SeatLine, Ticket } from '../features/orders/api/types'
import type { Area, Facility } from '../features/pitches/api/types'
import type { PaymentInfo, Pricing } from '../lib/contract'
import { addDays, DEFAULT_ZONE, HOUR, localDate, localMinutes, MINUTE, toInstant, weekdayOf } from '../lib/time'
import { areaSeeds, competitions, facilitySeeds, pitchSeeds, samplePeople, seatCategories, stadiumSeed, teams } from './catalogue'
import { chance, hashOf, pick, reference, uuid } from './hash'
import { MAX_SLOTS } from './limits'
import { isPeak, priceOf, SLOT_MINUTES, spanNote, spanOf } from './rules'
import type {
  Person,
  StoredAudit,
  StoredBlock,
  StoredBooking,
  StoredCustomer,
  StoredLayout,
  StoredMatch,
  StoredOrder,
  StoredPitch,
  StoredStadium,
  StoredStaff,
} from './state'

export type Seed = {
  areas: Area[]
  facilities: Facility[]
  pitches: StoredPitch[]
  bookings: StoredBooking[]
  blocks: StoredBlock[]
  stadiums: StoredStadium[]
  layouts: StoredLayout[]
  matches: StoredMatch[]
  orders: StoredOrder[]
  customers: StoredCustomer[]
  staff: StoredStaff[]
  audit: StoredAudit[]
}

const iso = (instant: number) => new Date(instant).toISOString().replace('.000Z', 'Z')

export const layoutId = (stadiumId: string, version: string) => `${stadiumId}:${version}`

export function pricingOf(lines: { priceMinor: number; feeMinor: number }[]): Pricing {
  const subtotalMinor = lines.reduce((sum, l) => sum + l.priceMinor, 0)
  const feesMinor = lines.reduce((sum, l) => sum + l.feeMinor, 0)
  return { subtotalMinor, feesMinor, totalMinor: subtotalMinor + feesMinor, currency: 'SAR' }
}

export function payment(key: string, amountMinor: number, status: PaymentInfo['status'], provider: PaymentInfo['provider']): PaymentInfo {
  return { id: uuid(`payment:${key}`), provider, status, amountMinor, currency: 'SAR', attempts: status === 'pending' ? 0 : 1 }
}

function customers(now: number): StoredCustomer[] {
  return samplePeople.map((name, i) => {
    const createdAt = now - (3 + (hashOf(`since:${i}`) % 200)) * 24 * HOUR
    const guest = i % 4 === 3
    return {
      id: uuid(`customer:${i}`),
      kind: guest ? 'guest' : 'member',
      name,
      email: guest ? null : `player${String(i + 1).padStart(2, '0')}@example.com`,
      phone: `+20100000${String(1000 + (hashOf(`phone:${i}`) % 9000))}`,
      createdAt,
      lastActivityAt: now - (hashOf(`active:${i}`) % 72) * HOUR,
    }
  })
}

const asPerson = (c: StoredCustomer): Person => ({ id: c.id, name: c.name ?? '', phone: c.phone ?? '' })

const demand = [0.18, 0.2, 0.22, 0.26, 0.28, 0.26, 0.24, 0.26, 0.34, 0.42, 0.6, 0.72, 0.8, 0.84, 0.76, 0.6, 0.42]

function bookings(now: number, pitches: StoredPitch[], people: StoredCustomer[], blocks: StoredBlock[]): StoredBooking[] {
  const today = localDate(now, DEFAULT_ZONE)
  const result: StoredBooking[] = []
  for (const pitch of pitches) {
    for (let day = -95; day <= 14; day++) {
      const date = addDays(today, day)
      const hours = pitch.openingHours.find((h) => h.weekday === weekdayOf(date))
      if (!hours) continue
      const { opens, closes } = spanOf(hours)
      const weekend = weekdayOf(date) >= 4 ? 0.1 : 0
      // The further ahead, the emptier: people book for the next few days.
      const ahead = day <= 0 ? 0 : day * 0.055
      for (let minute = opens; minute < closes; ) {
        const key = `${pitch.slug}:${date}:${minute}`
        const likely = demand[Math.min(demand.length - 1, Math.max(0, minute / 60 - 7))] + weekend - ahead
        if (chance(key) >= likely) {
          minute += SLOT_MINUTES
          continue
        }
        const wanted = chance(`${key}:length`) < 0.28 ? 2 : 1
        const slots = Math.min(wanted, (closes - minute) / SLOT_MINUTES)
        const start = toInstant(date, minute, DEFAULT_ZONE)
        const end = start + slots * SLOT_MINUTES * MINUTE
        minute += slots * SLOT_MINUTES
        if (blocks.some((b) => b.pitchId === pitch.id && Date.parse(b.startsAt) < end && start < Date.parse(b.endsAt))) continue
        result.push(booking(key, pitch, people, start, end, slots, now))
      }
    }
  }
  return result
}

function booking(
  key: string,
  pitch: StoredPitch,
  people: StoredCustomer[],
  start: number,
  end: number,
  slots: number,
  now: number,
): StoredBooking {
  const lines = Array.from({ length: slots }, (_, i) =>
    priceOf(isPeak(start + i * HOUR, pitch.peakRules, DEFAULT_ZONE) ? pitch.peakPriceMinor : pitch.priceMinor),
  )
  const pricing = pricingOf(lines)
  const byStaff = chance(`${key}:source`) < 0.24
  const unpaid = byStaff && chance(`${key}:paid`) < 0.55 && end > now - 2 * HOUR
  const fate = chance(`${key}:fate`)
  const status = fate < 0.06 ? 'cancelled' : end > now ? 'confirmed' : fate < 0.11 ? 'noShow' : 'completed'
  const customer = pick(people, `${key}:who`)
  const createdAt = Math.min(now - 5 * MINUTE, start - (2 + (hashOf(`${key}:lead`) % 90)) * HOUR)
  const confirmedAt = createdAt + 3 * MINUTE
  const cancelledAt = status === 'cancelled' ? Math.min(now - MINUTE, start - 7 * HOUR) : null
  const provider = byStaff ? 'onSite' : 'demo'
  const history: StoredBooking['history'] = [
    byStaff
      ? { at: iso(createdAt), from: null, to: 'confirmed', actor: 'staff', actorName: STAFF_NAME, reason: null }
      : { at: iso(createdAt), from: null, to: 'held', actor: 'customer', actorName: null, reason: null },
  ]
  if (!byStaff) {
    history.push(
      { at: iso(createdAt + MINUTE), from: 'held', to: 'pendingPayment', actor: 'customer', actorName: null, reason: null },
      { at: iso(confirmedAt), from: 'pendingPayment', to: 'confirmed', actor: 'system', actorName: null, reason: null },
    )
  }
  if (cancelledAt) history.push({ at: iso(cancelledAt), from: 'confirmed', to: 'cancelled', actor: 'customer', actorName: null, reason: null })
  if (status === 'completed') history.push({ at: iso(end), from: 'confirmed', to: 'completed', actor: 'system', actorName: null, reason: null })
  if (status === 'noShow') history.push({ at: iso(start + 20 * MINUTE), from: 'confirmed', to: 'noShow', actor: 'staff', actorName: STAFF_NAME, reason: null })
  return {
    id: uuid(`booking:${key}`),
    code: reference('ML', key),
    pitchId: pitch.id,
    start,
    end,
    slots,
    status,
    source: byStaff ? 'panel' : 'online',
    person: byStaff ? { id: null, name: customer.name ?? '', phone: customer.phone ?? '' } : asPerson(customer),
    pricing,
    players: chance(`${key}:players`) < 0.6 ? pitch.players : null,
    payment: unpaid ? null : payment(key, pricing.totalMinor, status === 'cancelled' ? 'refunded' : 'succeeded', provider),
    deadline: null,
    note: null,
    refundedMinor: status === 'cancelled' && !unpaid ? pricing.totalMinor : null,
    createdAt,
    confirmedAt: byStaff ? createdAt : confirmedAt,
    cancelledAt,
    history,
    version: history.length,
  }
}

/** A customer in the middle of booking right now: one still choosing, one at the payment step. */
function unfinished(now: number, pitches: StoredPitch[], people: StoredCustomer[], taken: StoredBooking[], blocks: StoredBlock[]): StoredBooking[] {
  const result: StoredBooking[] = []
  const today = localDate(now, DEFAULT_ZONE)
  const plans = [
    { pitch: pitches[2], status: 'held' as const, deadline: now + 7 * MINUTE + 40_000 },
    { pitch: pitches[5], status: 'pendingPayment' as const, deadline: now + 4 * MINUTE + 10_000 },
  ]
  for (const plan of plans) {
    const from = Math.floor(localMinutes(now, DEFAULT_ZONE) / 60) + 1
    for (let step = 0; step < 30; step++) {
      const hour = from + step
      const date = addDays(today, Math.floor(hour / 24))
      const start = toInstant(date, (hour % 24) * 60, DEFAULT_ZONE)
      const end = start + HOUR
      const hours = plan.pitch.openingHours.find((h) => h.weekday === weekdayOf(date))
      if (!hours) continue
      const { opens, closes } = spanOf(hours)
      if ((hour % 24) * 60 < opens || (hour % 24) * 60 >= closes) continue
      const busy =
        taken.some((b) => b.pitchId === plan.pitch.id && b.status === 'confirmed' && b.start < end && start < b.end) ||
        blocks.some((b) => b.pitchId === plan.pitch.id && Date.parse(b.startsAt) < end && start < Date.parse(b.endsAt))
      if (busy) continue
      const key = `unfinished:${plan.status}`
      const price = priceOf(isPeak(start, plan.pitch.peakRules, DEFAULT_ZONE) ? plan.pitch.peakPriceMinor : plan.pitch.priceMinor)
      const pricing = pricingOf([price])
      const paying = plan.status === 'pendingPayment'
      result.push({
        id: uuid(key),
        code: reference('ML', key),
        pitchId: plan.pitch.id,
        start,
        end,
        slots: 1,
        status: plan.status,
        source: 'online',
        person: paying ? asPerson(people[6]) : null,
        pricing,
        players: null,
        payment: paying ? payment(key, pricing.totalMinor, 'pending', 'demo') : null,
        deadline: plan.deadline,
        note: null,
        refundedMinor: null,
        createdAt: now - 2 * MINUTE,
        confirmedAt: null,
        cancelledAt: null,
        history: [
          { at: iso(now - 2 * MINUTE), from: null, to: 'held', actor: 'customer', actorName: null, reason: null },
          ...(paying
            ? [{ at: iso(now - MINUTE), from: 'held' as const, to: 'pendingPayment' as const, actor: 'customer' as const, actorName: null, reason: null }]
            : []),
        ],
        version: paying ? 2 : 1,
      })
      break
    }
  }
  return result
}

const ADMIN_NAME = 'نادين سالم'
export const STAFF_NAME = 'كريم فؤاد'

function blocks(now: number, pitches: StoredPitch[]): StoredBlock[] {
  const today = localDate(now, DEFAULT_ZONE)
  const plan: [number, number, number, number, string][] = [
    [3, 0, 12, 15, 'صيانة أرضية الملعب'],
    [4, 0, 10, 12, 'تدريب مغلق'],
    [1, 1, 9, 13, 'تجديد الإضاءة'],
    [7, 2, 7, 11, 'صيانة الشبكة'],
    [0, 4, 8, 12, 'بطولة داخلية'],
    [3, -3, 12, 15, 'صيانة أرضية الملعب'],
  ]
  return plan.map(([index, day, from, to, reason]) => {
    const date = addDays(today, day)
    return {
      id: uuid(`block:${index}:${day}`),
      pitchId: pitches[index].id,
      startsAt: iso(toInstant(date, from * 60, DEFAULT_ZONE)),
      endsAt: iso(toInstant(date, to * 60, DEFAULT_ZONE)),
      reason,
      createdBy: STAFF_NAME,
    }
  })
}

const stadiums = (): StoredStadium[] => {
  const { id, slug, name, city, layoutVersion } = stadiumSeed
  return [{ id, slug, name, city, layoutVersion, active: true, version: 1 }]
}

const layouts = (now: number): StoredLayout[] => [
  {
    id: layoutId(stadiumSeed.id, stadiumSeed.layoutVersion),
    stadiumId: stadiumSeed.id,
    layoutVersion: stadiumSeed.layoutVersion,
    seatCount: seatCategories.reduce((sum, c) => sum + c.seats, 0),
    categories: seatCategories.map(({ id, name, color, seats }) => ({ id, name, color, seats })),
    design: null,
    document: null,
    createdAt: now - 90 * 24 * HOUR,
    createdBy: null,
  },
]

const league = (round: number) => ({ ar: `الجولة ${new Intl.NumberFormat('ar-EG').format(round)}`, en: `Round ${round}` })

/** Index of home and away, days from now, hour, filled share, and what is special about the match. */
const matchPlan: [number, number, number, number, number, 'gate' | 'scheduled' | 'full' | 'cancelled' | null][] = [
  [0, 1, 0, 0, 0.71, 'gate'],
  [2, 3, 1, 20, 0.62, null],
  [4, 5, 4, 18, 0.48, null],
  [6, 7, 6, 21, 1, 'full'],
  [1, 2, 9, 20, 0.36, null],
  [3, 0, 13, 19, 0.29, null],
  [5, 6, 16, 20, 0.18, 'cancelled'],
  [7, 4, 20, 18, 0.12, null],
  [0, 2, 34, 20, 0, 'scheduled'],
  [1, 3, 48, 19, 0, 'scheduled'],
  [4, 0, -5, 20, 0.83, null],
  [6, 1, -12, 19, 0.77, null],
  [2, 5, -21, 20, 0.69, null],
  [7, 3, -40, 18, 0.74, null],
]

function matches(now: number): StoredMatch[] {
  const today = localDate(now, DEFAULT_ZONE)
  return matchPlan.map(([home, away, day, hour, filled, special], i) => {
    // The gate match kicks off about an hour and a half from now, so its gates are always open.
    const kickoff =
      special === 'gate'
        ? Math.ceil((now + 75 * MINUTE) / (30 * MINUTE)) * 30 * MINUTE
        : toInstant(addDays(today, day), hour * 60, DEFAULT_ZONE)
    const cup = i % 3 === 0
    return {
      id: uuid(`match:${i}`),
      slug: `${teams[home].slug}-v-${teams[away].slug}`,
      stadiumId: stadiumSeed.id,
      layoutVersion: stadiumSeed.layoutVersion,
      competitionId: competitions[cup ? 0 : 1].id,
      round: cup ? { ar: 'نصف النهائي', en: 'Semi-final' } : league(5 + i),
      homeId: teams[home].id,
      awayId: teams[away].id,
      kickoff,
      salesOpen: special === 'scheduled' ? now + (day - 28) * 24 * HOUR : kickoff - 40 * 24 * HOUR,
      salesClose: kickoff,
      salesPaused: i === 7,
      cancelled: special === 'cancelled',
      prices: seatCategories.map((c) => ({
        categoryId: c.id,
        priceMinor: c.priceMinor,
        soldAtMinor: c.priceMinor,
        seededSold: special === 'cancelled' ? 0 : special === 'full' ? c.seats : Math.round(c.seats * Math.min(1, filled * (1.25 - c.id * 0.1))),
        held: special === 'full' || filled === 0 || day < 0 ? 0 : hashOf(`held:${i}:${c.id}`) % 30,
      })),
      version: 1,
    }
  })
}

export function seatLine(categoryId: number, priceMinor: number, key: string, offset: number): SeatLine {
  const category = seatCategories.find((c) => c.id === categoryId) ?? seatCategories[0]
  const number = (hashOf(`${key}:number`) % 20) + 1 + offset
  const row = (hashOf(`${key}:row`) % 14) + 1
  return {
    seat: hashOf(`${key}:seat`) % 50_000 + offset,
    block: pick(category.blocks, `${key}:block`),
    row,
    number,
    categoryId,
    ...priceOf(priceMinor),
  }
}

function orders(now: number, list: StoredMatch[], people: StoredCustomer[]): StoredOrder[] {
  const result: StoredOrder[] = []
  list.forEach((match, m) => {
    if (match.salesOpen > now) return
    const count = m === 0 ? 14 : 6 + (hashOf(`orders:${m}`) % 7)
    for (let n = 0; n < count; n++) {
      const key = `order:${m}:${n}`
      const customer = pick(people, `${key}:who`)
      const price = match.prices[hashOf(`${key}:category`) % match.prices.length]
      const size = 1 + (hashOf(`${key}:size`) % 4)
      const lines = Array.from({ length: size }, (_, i) => seatLine(price.categoryId, price.priceMinor, key, i))
      const pricing = pricingOf(lines)
      const fate = chance(`${key}:fate`)
      const paying = m === 1 && n === 0
      const status = match.cancelled ? 'cancelled' : paying ? 'pendingPayment' : fate < 0.12 ? 'cancelled' : fate < 0.18 ? 'expired' : 'confirmed'
      const sold = status === 'confirmed' || status === 'cancelled'
      const createdAt = paying ? now - MINUTE : Math.min(now, match.kickoff) - (2 + (hashOf(`${key}:lead`) % 480)) * HOUR
      const past = match.kickoff < now
      const entered = status === 'confirmed' && (past ? chance(`${key}:in`) < 0.92 : m === 0 && n % 5 === 1)
      const usedAt = past ? match.kickoff - (10 + (hashOf(`${key}:gate`) % 80)) * MINUTE : now - (4 + (n % 9) * 3) * MINUTE
      const tickets: Ticket[] = sold
        ? lines.map((seat, i) => ({
            id: uuid(`ticket:${key}:${i}`),
            code: reference('TK', `${key}:${i}`),
            seat,
            status: status === 'cancelled' ? 'cancelled' : entered ? 'used' : 'valid',
            usedAt: entered ? iso(usedAt) : null,
          }))
        : []
      const history: StoredOrder['history'] = [
        { at: iso(createdAt), from: null, to: 'pendingPayment', actor: 'customer', actorName: null, reason: null },
      ]
      if (sold) history.push({ at: iso(createdAt + MINUTE), from: 'pendingPayment', to: 'confirmed', actor: 'system', actorName: null, reason: null })
      if (status === 'expired') history.push({ at: iso(createdAt + 5 * MINUTE), from: 'pendingPayment', to: 'expired', actor: 'system', actorName: null, reason: null })
      if (status === 'cancelled') {
        history.push(
          match.cancelled
            ? { at: iso(now - 26 * HOUR), from: 'confirmed', to: 'cancelled', actor: 'staff', actorName: ADMIN_NAME, reason: 'أعمال صيانة في الملعب' }
            : { at: iso(createdAt + HOUR), from: 'confirmed', to: 'cancelled', actor: 'customer', actorName: null, reason: null },
        )
      }
      result.push({
        id: uuid(key),
        code: reference('MQ', key),
        status,
        matchId: match.id,
        seatLines: lines,
        pricing,
        payment: payment(key, pricing.totalMinor, status === 'pendingPayment' ? 'pending' : status === 'expired' ? 'cancelled' : status === 'cancelled' ? 'refunded' : 'succeeded', 'demo'),
        deadline: paying ? now + 3 * MINUTE + 30_000 : null,
        person: asPerson(customer),
        tickets,
        refundedMinor: status === 'cancelled' ? pricing.totalMinor : null,
        createdAt,
        history,
        version: history.length,
      })
    }
  })
  return result
}

function staff(now: number, secrets: string[]): StoredStaff[] {
  const member = (key: string, name: string, role: StoredStaff['role'], over: Partial<StoredStaff> = {}): StoredStaff => ({
    id: uuid(`staff:${key}`),
    name,
    email: `${key}@maq3ad.test`,
    role,
    active: true,
    secret: null,
    twoFactorEnabled: false,
    recoveryCodes: [],
    mustChangePassword: false,
    lastLoginAt: null,
    ...over,
  })
  return [
    member('admin', ADMIN_NAME, 'admin', { secret: secrets[0], twoFactorEnabled: true, recoveryCodes: ['7KQ2M-9XWDR'], lastLoginAt: now - 20 * HOUR }),
    member('staff', STAFF_NAME, 'staff', { secret: secrets[1], twoFactorEnabled: true, recoveryCodes: ['H4TNP-3BVZC'], lastLoginAt: now - 3 * HOUR }),
    member('gate', 'هبة رشدي', 'staff', { mustChangePassword: true }),
    member('former', 'شادي نصر', 'staff', { active: false, lastLoginAt: now - 60 * 24 * HOUR }),
  ]
}

/** What the server notes about a booking, for the actions it has a note for. */
function noteOf(action: string, b: StoredBooking): string | null {
  const pitch = pitchSeeds.find((p) => p.id === b.pitchId)
  const span = (from: number) => spanNote(pitch?.slug ?? '', from, from + b.end - b.start, DEFAULT_ZONE)
  if (action === 'pitchBooking.create') return span(b.start)
  if (action === 'pitchBooking.move') return `${span(b.start - HOUR)} -> ${span(b.start)}`
  return action === 'pitchBooking.markPaid' ? String(b.pricing.totalMinor) : null
}

function audit(now: number, team: StoredStaff[], list: StoredBooking[], buyers: StoredOrder[], people: StoredCustomer[]): StoredAudit[] {
  const recent = list.filter((b) => b.source === 'panel' && b.createdAt > now - 10 * 24 * HOUR).slice(0, 70)
  const entries: StoredAudit[] = recent.map((b, i) => {
    const action = ['pitchBooking.create', 'pitchBooking.markPaid', 'pitchBooking.revealPhone', 'pitchBooking.move', 'pitchBooking.correctContact'][i % 5]
    const actor = team[i % 3 === 0 ? 0 : 1]
    return {
      id: uuid(`audit:${i}`),
      at: iso(now - (i * 2.7 + 0.4) * HOUR),
      actor: { id: actor.id, name: actor.name, role: actor.role },
      action,
      subject: { kind: 'pitchBooking', id: b.id, code: b.code },
      summary: noteOf(action, b),
    }
  })
  const admin = { id: team[0].id, name: team[0].name, role: team[0].role }
  buyers.slice(0, 6).forEach((o, i) =>
    entries.push({
      id: uuid(`audit:order:${i}`),
      at: iso(now - (i * 9 + 5) * HOUR),
      actor: admin,
      action: i % 2 ? 'ticketOrder.revealPhone' : 'ticketOrder.correctContact',
      subject: { kind: 'ticketOrder', id: o.id, code: o.code },
      summary: null,
    }),
  )
  people.slice(0, 5).forEach((c, i) =>
    entries.push({
      id: uuid(`audit:customer:${i}`),
      at: iso(now - (i * 13 + 7) * HOUR),
      actor: admin,
      action: i % 2 ? 'customer.reveal' : 'customer.view',
      subject: { kind: 'customer', id: c.id, code: null },
      summary: null,
    }),
  )
  return entries.sort((a, b) => b.at.localeCompare(a.at))
}

/** Everything the mock starts with. The same `now` and secrets always give the same data. */
export function createSeed(now: number, secrets: string[]): Seed {
  const people = customers(now)
  const pitches = pitchSeeds.map((p) => ({ ...p, slotMinutes: SLOT_MINUTES, maxSlots: MAX_SLOTS, version: 1 }))
  const blocked = blocks(now, pitches)
  const settled = bookings(now, pitches, people, blocked)
  const open = unfinished(now, pitches, people, settled, blocked)
  const list = [...settled, ...open]
  const games = matches(now)
  const sold = orders(now, games, people)
  const team = staff(now, secrets)
  return {
    areas: areaSeeds,
    facilities: facilitySeeds,
    pitches,
    bookings: list,
    blocks: blocked,
    stadiums: stadiums(),
    layouts: layouts(now),
    matches: games,
    orders: sold,
    customers: people,
    staff: team,
    audit: audit(now, team, list, sold, people),
  }
}
