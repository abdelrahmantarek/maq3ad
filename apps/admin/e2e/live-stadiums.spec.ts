import type { Page } from '@playwright/test'
import type { PanelStadium, PanelStadiumDetail } from '../src/features/stadiums/api'
import { templates } from '../src/features/stadiums/builder'
import { stadiumTexts } from '../src/i18n/stadiums'
import { formatNumber } from '../src/lib/format'
import { Customer, expect, HOUR, NEEDS_SERVER, requestId, test, type Server } from './live'
import type { Panel } from './support'

test.skip(...NEEDS_SERVER)

type Match = { id: string; layoutVersion: string; version: number }

const mark = () => Math.random().toString(36).slice(2, 7)
const layoutOf = ({ layout }: PanelStadiumDetail) => layout
const next = (panel: Panel) => panel.button(panel.t.actions.next).click()
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true })
const closing = (page: Page, panel: Panel) => {
  const s = stadiumTexts[panel.lang]
  return page.getByRole('group', { name: s.builder.categories.brush }).getByText(s.map.closed, { exact: true })
}
const block = (page: Page, panel: Panel, label: string) =>
  page.getByRole('button', { name: new RegExp(`^${panel.lang === 'ar' ? 'بلوك' : 'Block'} ${panel.digits(label)}[،,]`) })

/** From the first step to the page of the new stadium. */
async function build(page: Page, panel: Panel, desk: Server, template: (typeof templates)[number]) {
  const s = stadiumTexts[panel.lang]
  const name = { ar: `استاد التجربة ${mark()}`, en: `Trial Stadium ${mark()}` }
  await page.goto('/stadiums/new')
  // By how it begins: the description of another template may hold the same word.
  await page.getByRole('radio', { name: new RegExp(`^${s.builder.templates[template][0]}`) }).check({ force: true })
  await next(panel)
  await expect(heading(page, s.builder.size.title)).toBeVisible()
  await next(panel)
  await expect(heading(page, s.builder.categories.title)).toBeVisible()
  await next(panel)
  for (const [label, text] of [
    [s.details.nameAr, name.ar], [s.details.nameEn, name.en], [s.details.cityAr, 'مدينة الواحة'], [s.details.cityEn, 'Oasis City'],
  ]) await page.getByLabel(label, { exact: true }).fill(text)
  const capacity = await page.locator('form [role="status"]').last().textContent()
  await panel.button(s.builder.preview.create).click()
  await panel.toast(s.builder.preview.created)
  await expect(page.getByRole('heading', { level: 1, name: name[panel.lang] })).toBeVisible()
  const id = page.url().split('/').at(-1)!
  return { name, capacity, stadium: await desk.get<PanelStadiumDetail>(`/stadiums/${id}`) }
}

/** Stadiums cannot be deleted, so the journey leaves its own out of the way of the next one. */
async function switchOff(desk: Server, id: string) {
  const { version } = await desk.get<PanelStadium>(`/stadiums/${id}`)
  await desk.call('PATCH', `/stadiums/${id}`, { version, active: false })
}

for (const template of templates) {
  test(`${template}: a stadium, a match in it, and a new layout that the match does not take`, async ({ page, panel, t, desk }) => {
    const s = stadiumTexts[panel.lang]
    const { name, capacity, stadium } = await build(page, panel, desk, template)
    expect(stadium.design?.template).toBe(template)
    // The numbers the page showed before saving are the numbers of the server.
    expect(capacity).toContain(formatNumber(stadium.seatCount, panel.lang))
    expect(stadium.categories.reduce((sum, c) => sum + c.seats, 0)).toBe(stadium.sellableSeats)

    await panel.go('/matches')
    await panel.button(t.matches.create).click()
    const form = panel.dialog(t.matches.form.createTitle)
    await panel.choose(t.matches.form.home, { index: 1 }, form)
    await panel.choose(t.matches.form.away, { index: 2 }, form)
    await panel.choose(t.matches.form.competition, { index: 1 }, form)
    await panel.choose(t.matches.form.stadium, { label: name[panel.lang] }, form)
    const prices = form.locator('input[inputmode="decimal"]')
    await expect(prices).toHaveCount(stadium.categories.length)
    for (let i = 0; i < stadium.categories.length; i++) await prices.nth(i).fill(String(300 - i * 50))
    const day = new Date(Date.now() + 30 * 24 * HOUR).toISOString().slice(0, 10)
    await form.getByLabel(`${t.orders.panel.kickoff}: ${t.matches.form.kickoffDate}`, { exact: true }).fill(day)
    await panel.button(t.matches.form.createSubmit, form).click()
    await panel.toast(t.matches.form.created)
    const matchId = page.url().split('/').at(-1)!
    const match = await desk.get<Match>(`/matches/${matchId}`)
    expect(match.layoutVersion).toBe(stadium.layoutVersion)
    const order = await (await Customer.arrive()).buyTickets(matchId, 2)
    expect(order.tickets).toHaveLength(2)

    // One block closed: another layout, for matches from now on.
    await page.goto(`/stadiums/${stadium.id}/edit?step=categories`)
    const first = layoutOf(stadium).blocks[0].label
    await closing(page, panel).click()
    await block(page, panel, first).click()
    await next(panel)
    await panel.button(s.builder.preview.save).click()
    await panel.toast(s.builder.preview.saved)
    const changed = await desk.get<PanelStadiumDetail>(`/stadiums/${stadium.id}`)
    expect(changed.layoutVersion).not.toBe(stadium.layoutVersion)
    expect(changed.seatCount).toBe(stadium.seatCount)
    expect(changed.sellableSeats).toBeLessThan(stadium.sellableSeats)
    expect(changed.versions.map((v) => [v.layoutVersion, v.upcomingMatches])).toEqual([[changed.layoutVersion, 0], [stadium.layoutVersion, 1]])
    const kept = await desk.get<Match>(`/matches/${matchId}`)
    expect(kept.layoutVersion).toBe(stadium.layoutVersion)
    await desk.call('POST', `/matches/${matchId}/cancel`, { reason: 'End of the test', version: kept.version, requestId: requestId() })
    await switchOff(desk, stadium.id)
  })
}

test('two desks and one layout: the second is told, keeps its work and decides', async ({ page, panel, t, desk, refusals }) => {
  const s = stadiumTexts[panel.lang]
  const { stadium } = await build(page, panel, desk, 'single')
  const [first, second] = layoutOf(stadium).blocks.map((b) => b.label)
  await page.goto(`/stadiums/${stadium.id}/edit?step=categories`)
  await closing(page, panel).click()
  await block(page, panel, first).click()
  await next(panel)

  // The other desk closes another block meanwhile.
  const { layout, design, categories, version } = stadium
  if (!('format' in layout)) throw new Error('not a layout of the builder')
  await desk.call('PUT', `/stadiums/${stadium.id}/layout`, {
    version, shape: layout.shape, design,
    categories: categories.map(({ id, name, color }) => ({ id, name, color })),
    blocks: layout.blocks.map(({ stand, tier, label, category, away, rows }) => ({
      stand, tier, label, rows: rows.map(([, , count]) => count), ...(label === second ? { category: 0 } : { category, ...(away && { away }) }),
    })),
  })

  refusals.add('409 version_conflict')
  await panel.button(s.builder.preview.save).click()
  await expect(page.getByText(t.errors.version_conflict)).toBeVisible()
  await expect(page.getByText(s.builder.changedElsewhere)).toBeVisible()
  await panel.button(s.builder.preview.save).click()
  await panel.toast(s.builder.preview.saved)
  const saved = await desk.get<PanelStadiumDetail>(`/stadiums/${stadium.id}`)
  expect(layoutOf(saved).blocks.filter((b) => b.category === 0).map((b) => b.label)).toEqual([first])
  expect(saved.versions).toHaveLength(3)

  // What the server has against a layout is said in words, also when no field of the page carries it.
  await page.goto(`/stadiums/${stadium.id}/edit?step=categories`)
  await block(page, panel, second).click()
  await next(panel)
  refusals.add('400 validation_failed')
  await page.route('**/layout', async (route) => {
    const body = route.request().postDataJSON() as { categories: object[] }
    body.categories.push({ id: 60, name: { ar: 'بلا بلوك', en: 'Without a block' }, color: '#112233' })
    await route.continue({ postData: JSON.stringify(body) })
  })
  await panel.button(s.builder.preview.save).click()
  await expect(page.locator('form [role="alert"]')).toHaveText(/\S{3,}/)
  await page.unroute('**/layout')

  // All of it is in the log, with a name for every action.
  const logged = (action: 'stadium.create' | 'stadium.layout' | 'stadium.update') =>
    page.locator('main :is(tr, li)').filter({ hasText: stadium.slug, visible: true }).filter({ hasText: t.audit.actions[action] })
  await switchOff(desk, stadium.id)
  await panel.go('/audit')
  await expect(logged('stadium.create')).toHaveCount(1)
  await expect(logged('stadium.layout')).toHaveCount(2)
  await expect(logged('stadium.update')).toHaveCount(1)
})
