import { mkdir } from 'node:fs/promises'
import { request as http, type APIRequestContext } from '@playwright/test'
import type { Dictionary } from '../src/i18n'
import type { Paged } from '../src/lib/contract'
import { test as base, expect, Panel, type PanelOptions } from './support'

/**
 * Journeys against a real API server in development mode, never against sample data:
 *   E2E_API_URL          the server itself, for its /api/dev tools
 *   E2E_BASE_URL         a live panel that is already running (optional; built and served when missing)
 *   MQ_STAFF_PASSWORD    password of the seeded staff accounts
 * They work on data they make themselves and can run any number of times on one database.
 */
export const LIVE = process.env.E2E_API_URL
const PASSWORD = process.env.MQ_STAFF_PASSWORD ?? ''
const FOLDER = 'node_modules/.tmp/e2e-live'

export const HOUR = 3_600_000
export const requestId = () => crypto.randomUUID().replace(/-/g, '')
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Direct calls: what customers and other desks do meanwhile. */
export class Server {
  private readonly root: string
  readonly http: APIRequestContext

  constructor(http: APIRequestContext, root: string) {
    this.http = http
    this.root = root
  }

  static async open(baseURL: string, root: string, storageState?: string) {
    const context = await http.newContext({ baseURL, storageState, extraHTTPHeaders: { 'X-Maq3ad-Client': 'e2e/1', 'Accept-Language': 'en' } })
    return new Server(context, root)
  }

  async call<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, data?: unknown): Promise<T> {
    const response = await this.http.fetch(this.root + path, { method, data })
    const text = await response.text()
    if (response.status() === 429) {
      // The limits of the server stay on, so a busy minute is waited out.
      await pause((Number(response.headers()['retry-after']) || 5) * 1000 + 500)
      return this.call<T>(method, path, data)
    }
    if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${text}`)
    return (text ? JSON.parse(text) : undefined) as T
  }
  get = <T>(path: string) => this.call<T>('GET', path)
  post = <T>(path: string, data?: unknown) => this.call<T>('POST', path, data)
}

/** The code an authenticator app would show, once the server would take it. */
export async function currentCode(email: string): Promise<string> {
  const dev = await Server.open(LIVE!, '/api/dev')
  const { code, usableAt, serverTime } = await dev.get<{ code: string; usableAt: string; serverTime: string }>(`/totp?email=${encodeURIComponent(email)}`)
  await dev.http.dispose()
  const early = Date.parse(usableAt) - Date.parse(serverTime)
  if (early > 0) await pause(early + 200)
  return code
}

type Who = 'admin' | 'staff'
type Sessions = Record<Who, string>

/** Signs in once for the whole run: accounts pause after a few attempts, and a code works once. */
async function signedIn(baseURL: string, who: Who): Promise<string> {
  const file = `${FOLDER}/${who}.json`
  const email = `${who}@maq3ad.test`
  const server = await Server.open(baseURL, '/api/panel/v1')
  await server.post('/auth/login', { email, password: PASSWORD })
  await server.post('/auth/2fa/verify', { code: await currentCode(email) })
  await server.http.storageState({ path: file })
  await server.http.dispose()
  return file
}

export type Ticket = { id: string; code: string; status: string }
export type TicketOrder = { id: string; code: string; status: string; tickets: Ticket[] }
type Payment = { payment: { id: string } | null }

/** Somebody on the public site, as a guest. */
export class Customer {
  private readonly server: Server
  private readonly acceptance: object
  readonly id: string

  constructor(server: Server, id: string, acceptance: object) {
    this.server = server
    this.id = id
    this.acceptance = acceptance
  }

  static async arrive() {
    const server = await Server.open(LIVE!, '/api/app/v1')
    const { user } = await server.post<{ user: { id: string } }>('/auth/guest')
    const { legal } = await server.get<{ legal: { termsVersion: string } }>('/auth/session')
    return new Customer(server, user.id, { terms: true, termsVersion: legal.termsVersion, dataTransfer: true })
  }

  readonly contact = { name: 'Sample Visitor', phone: `+2010000${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}` }

  private async pay({ payment }: Payment) {
    await this.server.post(`/payments/${payment!.id}/demo`, { outcome: 'succeed', requestId: requestId() })
  }

  async buyTickets(matchId: string, count: number): Promise<TicketOrder> {
    const { taken, seatCount } = await this.server.get<{ taken: string; seatCount: number }>(`/matches/${matchId}/seats`)
    const bits = Buffer.from(taken, 'base64')
    const free: number[] = []
    // From a random place, so that two runs do not reach for the same seats.
    const first = Math.floor(Math.random() * seatCount)
    for (let i = 0; i < seatCount && free.length < count; i++) {
      const seat = (first + i) % seatCount
      if (!((bits[seat >> 3] >> (seat & 7)) & 1)) free.push(seat)
    }
    const { pricing } = await this.server.call<{ pricing: { totalMinor: number } }>('PUT', `/matches/${matchId}/hold`, { seats: free })
    const order = await this.server.post<TicketOrder & Payment>('/ticket-orders', {
      matchId, seats: free, totalMinor: pricing.totalMinor, contact: this.contact, acceptance: this.acceptance, requestId: requestId(),
    })
    await this.pay(order)
    return this.seeOrder(order.id)
  }

  /** The order as the site shows it to its customer. */
  seeOrder = (id: string) => this.server.get<TicketOrder>(`/ticket-orders/${id}`)

  /** Takes an hour of a pitch: only for the few minutes of a hold, or paid for. */
  async takeHour(pitchId: string, startsAt: string, paid = false): Promise<{ id: string; code: string }> {
    const booking = await this.server.post<{ id: string; code: string }>('/pitch-bookings', { pitchId, startsAt, slots: 1, requestId: requestId() })
    if (paid) {
      await this.pay(await this.server.post<Payment>(`/pitch-bookings/${booking.id}/checkout`, {
        contact: this.contact, acceptance: this.acceptance, requestId: requestId(),
      }))
    }
    return booking
  }

  /** Agrees to the time a desk moved their booking to. */
  accept = (bookingId: string) => this.server.post(`/pitch-bookings/${bookingId}/accept-change`, { requestId: requestId() })
}

type Slot = { startsAt: string; endsAt: string; localStart: string; status: string }
export type FreeHours = { pitchId: string; slug: string; date: string; slots: Slot[] }

/** A pitch and a coming day with this many free hours in a row. */
export async function freeHours(count: number): Promise<FreeHours> {
  const site = await Server.open(LIVE!, '/api/app/v1')
  const { items: pitches } = await site.get<Paged<{ id: string; slug: string }>>('/pitches?pageSize=50')
  const from = new Date(Date.now() + 2 * 24 * HOUR).toISOString().slice(0, 10)
  for (const pitch of pitches) {
    const { days } = await site.get<{ days: { date: string; slots: Slot[] }[] }>(`/pitches/${pitch.id}/availability?from=${from}&days=7`)
    for (const day of days) {
      const at = day.slots.findIndex((_, i) => {
        const row = day.slots.slice(i, i + count)
        // Before midnight, so that the hours belong to the day on screen.
        return row.length === count && row.every((s, n) => s.status === 'free' && s.localStart >= '10:00' && (n === 0 || s.startsAt === row[n - 1].endsAt))
      })
      if (at >= 0) return { pitchId: pitch.id, slug: pitch.slug, date: day.date, slots: day.slots.slice(at, at + count) }
    }
  }
  throw new Error(`No pitch has ${count} free hours in a row`)
}

type Fixtures = {
  t: Dictionary
  /** Who the browser is signed in as; `null` starts at the sign-in page. */
  as: Who | null
  panel: Panel
  /** Answers the journey provokes on purpose, as "409 slot_unavailable". */
  refusals: Set<string>
  desk: Server
}

export const test = base.extend<Fixtures & PanelOptions, { sessions: Sessions }>({
  as: ['admin', { option: true }],
  sessions: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide, info) => {
      if (!LIVE) return provide({ admin: '', staff: '' })
      if (!PASSWORD) throw new Error('MQ_STAFF_PASSWORD is not set')
      await mkdir(FOLDER, { recursive: true })
      const { baseURL } = info.project.use
      const [admin, staff] = await Promise.all([signedIn(baseURL!, 'admin'), signedIn(baseURL!, 'staff')])
      await provide({ admin, staff })
    },
    { scope: 'worker', timeout: 240_000 },
  ],
  storageState: async ({ sessions, as }, provide) => provide(LIVE && as ? sessions[as] : undefined),
  // eslint-disable-next-line no-empty-pattern
  refusals: async ({}, provide) => provide(new Set()),
  /** Fails on every answer nobody expected and on every error in the console. The clock stays real. */
  page: async ({ context, lang, theme, refusals }, provide) => {
    await context.addInitScript(
      ([l, th]) => {
        localStorage.setItem('mq-panel.lang', l)
        localStorage.setItem('mq-panel.theme', th)
      },
      [lang, theme],
    )
    const page = await context.newPage()
    const seen: Promise<string | null>[] = []
    const note = (problem: string) => seen.push(Promise.resolve(problem))
    page.on('pageerror', (error) => note(error.message))
    page.on('console', (message) => {
      // The browser logs every refused request as well; those are judged by their answer.
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) note(message.text())
    })
    page.on('response', (response) => {
      if (response.status() < 400) return
      const code = response.json().then((body: { code?: string }) => body.code, () => null)
      seen.push(
        code.then((text) => {
          const answer = `${response.status()} ${text ?? ''}`
          // The text is gone when the screen that asked has closed meanwhile; the status still counts.
          const expected = text === null ? [...refusals].some((refusal) => refusal.startsWith(answer)) : refusals.has(answer)
          return expected ? null : `${answer} ${response.request().method()} ${new URL(response.url()).pathname}`
        }),
      )
    })
    await provide(page)
    expect((await Promise.all(seen)).filter((problem) => problem !== null)).toEqual([])
  },
  panel: async ({ page, t, lang }, provide) => provide(new Panel(page, t, lang)),
  /** Another desk of the same staff, without a browser. */
  desk: async ({ sessions, baseURL }, provide) => {
    const desk = await Server.open(baseURL!, '/api/panel/v1', sessions.admin)
    await provide(desk)
    await desk.http.dispose()
  },
})

/** Every journey starts with `test.skip(...NEEDS_SERVER)`: a hook in this file would only reach the first of them. */
export const NEEDS_SERVER = [!LIVE, 'needs a real server: set E2E_API_URL'] as const

export { expect }
