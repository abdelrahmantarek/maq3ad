import type { Localized, Paged } from '../src/lib/contract'
import { Customer, expect, HOUR, NEEDS_SERVER, requestId, test, type Server } from './live'

test.skip(...NEEDS_SERVER)

type Match = { id: string; home: { name: Localized }; away: { name: Localized }; stadium: { slug: string }; kickoffAt: string; salesStatus: string; version: number; seatsAvailable?: number; prices?: unknown }
type Named = { id: string }

const iso = (at: number) => new Date(Math.floor(at / 60_000) * 60_000).toISOString().replace('.000', '')

test('an admin plans a match, moves it, stops its sales and calls it off', async ({ page, panel, t, desk, refusals }) => {
  // Far ahead and on a day of its own, so that runs do not meet in the stadium.
  const day = (offset: number) => new Date(Date.now() + offset * 24 * HOUR).toISOString().slice(0, 10)
  const far = 200 + Math.floor(Math.random() * 400)
  const { items } = await desk.get<Paged<Match>>('/matches?status=onSale&pageSize=100')
  // Another stadium may well have a match on the same evening.
  const other = items.filter((m) => m.stadium.slug === 'grand-oasis').at(-1)!

  await page.goto('/matches')
  await panel.button(t.matches.create).click()
  let dialog = panel.dialog(t.matches.form.createTitle)
  const field = (label: string) => dialog.getByLabel(label, { exact: true })
  const kickoff = (label: string) => field(`${t.orders.panel.kickoff}: ${label}`)
  await panel.choose(t.matches.form.home, { index: 1 }, dialog)
  await panel.choose(t.matches.form.away, { index: 2 }, dialog)
  await panel.choose(t.matches.form.competition, { index: 1 }, dialog)
  // With more than one stadium nothing is chosen for the person.
  const stadium = (await desk.get<(Named & { slug: string; name: Localized; categories: Named[] })[]>('/stadiums')).find((s) => s.slug === 'grand-oasis')!
  await panel.choose(t.matches.form.stadium, { label: stadium.name[panel.lang] }, dialog)
  const prices = dialog.locator('input[inputmode="decimal"]')
  const { length } = stadium.categories
  await expect(prices).toHaveCount(length)
  for (let i = 0; i < length; i++) await prices.nth(i).fill(String(1000 - i * 200))

  // The same evening as another match in this stadium.
  refusals.add('409 stadium_busy')
  const local = (at: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', ...options }).format(Date.parse(at))
  await kickoff(t.matches.form.kickoffDate).fill(local(other.kickoffAt, { dateStyle: 'short' }))
  await kickoff(t.matches.form.kickoffTime).fill(local(other.kickoffAt, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }))
  await panel.button(t.matches.form.createSubmit, dialog).click()
  await expect(dialog.getByText(t.errors.stadium_busy)).toBeVisible()
  await kickoff(t.matches.form.kickoffDate).fill(day(far))
  await panel.button(t.matches.form.createSubmit, dialog).click()
  await panel.toast(t.matches.form.created)
  await expect(page).toHaveURL(/\/matches\/[\w-]+$/)
  const id = page.url().split('/').at(-1)!
  const read = () => desk.get<Match & { salesCloseAt: string }>(`/matches/${id}`)
  const made = await read()
  expect(Date.parse(made.kickoffAt) - Date.parse(made.salesCloseAt)).toBe(HOUR)

  const order = await (await Customer.arrive()).buyTickets(id, 2)
  await panel.button(t.matches.actions.edit).click()
  dialog = panel.dialog(t.matches.form.editTitle)
  await kickoff(t.matches.form.kickoffDate).fill(day(far + 1))
  await expect(dialog.getByText(t.matches.form.rescheduleNote)).toBeVisible()
  await panel.button(t.matches.cancel.reasons[1], dialog).click()
  await panel.button(t.actions.save, dialog).click()
  await panel.toast(t.matches.form.saved)
  const moved = await read()
  expect(Date.parse(moved.kickoffAt)).toBeGreaterThan(Date.parse(made.kickoffAt))
  // The end of sales goes along with the match.
  expect(Date.parse(moved.kickoffAt) - Date.parse(moved.salesCloseAt)).toBe(HOUR)

  await panel.button(t.matches.actions.pause).click()
  await panel.toast(t.matches.paused)
  await panel.button(t.matches.actions.resume).click()
  await panel.toast(t.matches.resumed)

  await panel.button(t.matches.actions.cancel).click()
  dialog = panel.dialog(t.matches.cancel.title)
  await panel.button(t.matches.cancel.reasons[0], dialog).click()
  await dialog.getByLabel(t.matches.cancel.confirm).check()
  await panel.button(t.matches.cancel.submit, dialog).click()
  await panel.toast(t.matches.cancel.done)
  await expect(panel.button(t.matches.actions.cancel)).toHaveCount(0)

  // The buyer's order went with it.
  await panel.go('/orders')
  await page.getByRole('searchbox').fill(order.code)
  await page.getByRole('button', { name: new RegExp(order.code) }).click()
  await expect(panel.dialog(t.orders.panel.title)).toContainText(t.orders.statuses.cancelled)

  // The log says which match it was, with its times on the clock of the stadium.
  await panel.go('/audit?action=match.reschedule')
  const entry = page.locator('#main :is(tr, li)').filter({ has: page.locator(`a[href="/matches/${id}"]`), visible: true })
  await expect(entry).toContainText(made.home.name[panel.lang])
  await expect(entry).toContainText(made.away.name[panel.lang])
  await expect(entry).toContainText(`${day(far + 1)} ${local(moved.kickoffAt, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`)
  await expect(entry).not.toContainText(/\d\dZ/)
})

/** A match whose gates are open now: there is none in the sample data most of the day. */
async function matchTonight(desk: Server): Promise<Match> {
  const stadium = (await desk.get<{ id: string; slug: string; categories: { id: number }[] }[]>('/stadiums')).find((s) => s.slug === 'grand-oasis')!
  const [home, away] = await desk.get<Named[]>('/teams')
  const [competition] = await desk.get<Named[]>('/competitions')
  // Two hours apart from any other match, and still within the hours the gate is open.
  for (const minutes of [150, 90, 170, 70, 30]) {
    const at = Date.now() + minutes * 60_000
    const match = {
      competitionId: competition.id, homeTeamId: home.id, awayTeamId: away.id, stadiumId: stadium.id,
      kickoffAt: iso(at), salesCloseAt: iso(at), prices: stadium.categories.map((c) => ({ categoryId: c.id, priceMinor: 10_000 })),
    }
    try {
      return await desk.post<Match>('/matches', match)
    } catch (error) {
      if (!String(error).includes('stadium_busy')) throw error
    }
  }
  throw new Error('The stadium is taken all evening')
}

test('the gate tells its six answers apart on real tickets', async ({ page, panel, t, desk }) => {
  const tonight = await matchTonight(desk)
  try {
    const { items } = await desk.get<Paged<Match>>('/matches?status=onSale&pageSize=100')
    const later = items.filter((m) => Date.parse(m.kickoffAt) > Date.now() + 24 * HOUR).at(-1)!
    const customer = await Customer.arrive()
    const { tickets } = await customer.buyTickets(tonight.id, 2)
    const { tickets: early } = await customer.buyTickets(later.id, 1)
    const given = await customer.buyTickets(tonight.id, 1)
    const { version } = await desk.get<{ version: number }>(`/ticket-orders/${given.id}`)
    await desk.post(`/ticket-orders/${given.id}/cancel`, { reason: 'End of the test', version, requestId: requestId() })

    await page.goto(`/gate?match=${tonight.id}`)
    const field = page.getByLabel(t.gate.code, { exact: true })
    const verdict = page.locator('[data-result]')
    const check = async (code: string, result: keyof typeof t.gate.results) => {
      await field.fill(code)
      await panel.button(t.gate.submit).click()
      await expect(verdict).toHaveAttribute('data-result', result)
      await expect(verdict).toContainText(t.gate.results[result].title)
      await expect(verdict).toBeInViewport({ ratio: 0.9 })
    }
    const inside = page.locator('[data-admitted]')
    await expect(inside).toHaveAttribute('data-admitted', '0')
    await check(tickets[0].code.toLowerCase(), 'admitted')
    await expect(inside).toHaveAttribute('data-admitted', '1')
    await check(tickets[0].code, 'alreadyUsed')
    await check(given.tickets[0].code, 'cancelled')
    await check(early[0].code, 'wrongMatch')
    await check('TK-0000-0000', 'invalid')
    await check(tickets[1].code, 'admitted')
    await expect(inside).toHaveAttribute('data-admitted', '2')
    await panel.go(`/gate?match=${later.id}`)
    await panel.chosen(t.gate.match, later.id)
    await check(early[0].code, 'notYetOpen')
    await expect(page).not.toHaveURL(/TK-/)
  } finally {
    const { version } = await desk.get<Match>(`/matches/${tonight.id}`)
    await desk.post(`/matches/${tonight.id}/cancel`, { reason: 'End of the test', version, requestId: requestId() })
  }
})

test('an order whose tickets were used is cancelled knowingly, and the gate goes on counting them', async ({ page, panel, t, desk }) => {
  const tonight = await matchTonight(desk)
  try {
    const customer = await Customer.arrive()
    const { id, code, tickets } = await customer.buyTickets(tonight.id, 2)
    await page.goto(`/gate?match=${tonight.id}`)
    const inside = page.locator('[data-admitted]')
    const twoOfTwo = [panel.digits('2'), t.gate.admitted, panel.fill(t.gate.ofTotal, { total: panel.digits('2') })].join('')
    for (const [i, ticket] of tickets.entries()) {
      await page.getByLabel(t.gate.code, { exact: true }).fill(ticket.code)
      await panel.button(t.gate.submit).click()
      await expect(inside).toHaveAttribute('data-admitted', String(i + 1))
    }
    await expect(inside).toHaveText(twoOfTwo)

    // Without the acknowledgement the server refuses, whatever a client sends.
    const { version, usedTickets } = await desk.get<{ version: number; usedTickets: number }>(`/ticket-orders/${id}`)
    expect(usedTickets).toBe(2)
    await expect(desk.post(`/ticket-orders/${id}/cancel`, { reason: 'Unaware', version, requestId: requestId() })).rejects.toThrow(/409.*tickets_used/)

    await panel.go('/orders')
    await page.getByRole('searchbox').fill(code)
    await page.getByRole('button', { name: new RegExp(code) }).click()
    const details = panel.dialog(t.orders.panel.title)
    await panel.button(t.orders.cancel.action, details).click()
    const dialog = panel.dialog(t.orders.cancel.title)
    await expect(dialog).toContainText(panel.count(2, t.orders.cancel.used))
    await panel.button(t.orders.cancel.reasons[0], dialog).click()
    const submit = panel.button(t.orders.cancel.submit, dialog)
    await expect(submit).toBeDisabled()
    await dialog.getByLabel(t.orders.cancel.acknowledge).check()
    await submit.click()
    await panel.toast(panel.fill(t.orders.cancel.done, { code }))
    await expect(details).toContainText(t.orders.statuses.cancelled)

    const seen = await customer.seeOrder(id)
    expect([seen.status, ...seen.tickets.map((ticket) => ticket.status)]).toEqual(['cancelled', 'cancelled', 'cancelled'])
    await panel.go(`/gate?match=${tonight.id}`)
    await expect(inside).toHaveText(twoOfTwo)
  } finally {
    const { version } = await desk.get<Match>(`/matches/${tonight.id}`)
    await desk.post(`/matches/${tonight.id}/cancel`, { reason: 'End of the test', version, requestId: requestId() })
  }
})
