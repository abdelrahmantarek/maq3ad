import type { Panel } from './support'
import { expect, NOW, test } from './support'

test('bookings are filtered in the address and searched without it', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/bookings')
  const table = page.getByRole('table', { name: t.bookings.title })
  await expect(table.locator('tbody tr').first()).toBeVisible()
  await panel.choose(t.bookings.status, 'cancelled')
  await expect(page).toHaveURL(/status=cancelled/)
  await expect(table.getByText(t.bookings.statuses.confirmed, { exact: true })).toHaveCount(0)
  await expect(table.getByText(t.bookings.statuses.cancelled, { exact: true }).first()).toBeVisible()
  await panel.choose(t.bookings.status, '')
  const { bookings } = await panel.read()
  const wanted = bookings.find((b) => b.status === 'confirmed')!
  await page.getByRole('searchbox').fill(wanted.code)
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await expect(table).toContainText(wanted.code)
  await expect(page).not.toHaveURL(new RegExp(wanted.code))
  await table.locator('tbody tr').getByRole('button').click()
  await expect(panel.dialog(t.bookings.panel.title)).toContainText(wanted.code)
  await page.getByRole('searchbox').fill('no such booking')
  await expect(page.getByText(t.states.empty, { exact: true })).toBeVisible()
})

test('an order is cancelled with its reason and its tickets stop working', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/orders?status=confirmed')
  const table = page.getByRole('table', { name: t.orders.title })
  const { tickets, matches } = await panel.read()
  const open = new Set(matches.filter((m) => !m.cancelled && m.kickoff > Date.parse('2026-12-27T00:00:00Z')).map((m) => m.id))
  const ticket = tickets.find((x) => x.status === 'valid' && open.has(x.matchId))!
  // A ticket number finds its order.
  await page.getByRole('searchbox').fill(ticket.code)
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await table.locator('tbody tr').getByRole('button').click()
  const details = panel.dialog(t.orders.panel.title)
  await expect(details).toContainText(ticket.order)
  await panel.button(t.orders.cancel.action, details).click()
  const dialog = panel.dialog(t.orders.cancel.title)
  const submit = panel.button(/./, dialog.locator('footer')).last()
  await submit.click()
  await expect(dialog.getByText(t.form.reasonRequired)).toBeVisible()
  await panel.button(t.orders.cancel.reasons[0], dialog).click()
  await submit.click()
  await panel.toast(panel.fill(t.orders.cancel.done, { code: ticket.order }))
  await expect(details).toContainText(t.orders.statuses.cancelled)
  expect((await panel.read()).tickets.filter((x) => x.order === ticket.order).every((x) => x.status === 'cancelled')).toBe(true)
})

/** The orders for the next match, whose gates are open: each as its tickets. */
async function ordersTonight(panel: Panel) {
  const { tickets, matches } = await panel.read()
  const tonight = matches.filter((m) => !m.cancelled && m.kickoff > Date.parse(NOW)).sort((a, b) => a.kickoff - b.kickoff)[0]
  const valid = tickets.filter((x) => x.matchId === tonight.id && x.status === 'valid')
  const orders = [...new Set(valid.map((x) => x.order))].map((code) => valid.filter((x) => x.order === code))
  return { tonight, orders }
}

test('an order with used tickets is cancelled only by somebody who says they know', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/gate')
  const inside = page.locator('[data-admitted]')
  await expect(inside).toHaveAttribute('data-admitted', /\d+/)
  const before = Number(await inside.getAttribute('data-admitted'))
  const { tonight, orders } = await ordersTonight(panel)
  const order = orders.find((tickets) => tickets.length === 2)!
  const [{ order: code, orderMinor }] = order
  for (const [i, ticket] of order.entries()) {
    await page.getByLabel(t.gate.code, { exact: true }).fill(ticket.code)
    await panel.button(t.gate.submit).click()
    await expect(inside).toHaveAttribute('data-admitted', String(before + i + 1))
  }
  const counted = (await inside.textContent())!

  await panel.go('/orders')
  await page.getByRole('searchbox').fill(code)
  const found = page.getByRole('table', { name: t.orders.title }).locator('tbody tr')
  await expect(found).toHaveCount(1)
  await found.getByRole('button').click()
  const details = panel.dialog(t.orders.panel.title)
  await panel.button(t.orders.cancel.action, details).click()
  const dialog = panel.dialog(t.orders.cancel.title)
  const submit = panel.button(t.orders.cancel.submit, dialog)
  const known = dialog.getByLabel(t.orders.cancel.acknowledge)
  await expect(dialog).toContainText(panel.count(2, t.orders.cancel.used))
  await expect(dialog).toContainText(panel.money(orderMinor))
  await panel.button(t.orders.cancel.reasons[0], dialog).click()
  await expect(submit).toBeDisabled()
  await known.check()
  await expect(submit).toBeEnabled()
  await known.uncheck()
  await expect(submit).toBeDisabled()
  await known.check()
  await submit.click()
  await panel.toast(panel.fill(t.orders.cancel.done, { code }))
  await expect(details).toContainText(t.orders.statuses.cancelled)
  expect((await panel.read()).audit).toContainEqual({
    action: 'ticketOrder.cancel',
    summary: `2 seats, ${(orderMinor / 100).toFixed(2)} SAR, 2 tickets already used`,
  })

  // Whoever went in is still counted, in both numbers.
  await panel.go(`/gate?match=${tonight.id}`)
  await expect(inside).toHaveAttribute('data-admitted', String(before + 2))
  await expect(inside).toHaveText(counted)
})

test('a ticket used while the order is being cancelled is told before anything happens', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/orders?status=confirmed')
  const [[ticket]] = (await ordersTonight(panel)).orders
  await page.getByRole('searchbox').fill(ticket.code)
  const found = page.getByRole('table', { name: t.orders.title }).locator('tbody tr')
  await expect(found).toHaveCount(1)
  await found.getByRole('button').click()
  await panel.button(t.orders.cancel.action, panel.dialog(t.orders.panel.title)).click()
  const dialog = panel.dialog(t.orders.cancel.title)
  await panel.button(t.orders.cancel.reasons[0], dialog).click()
  await expect(dialog.getByLabel(t.orders.cancel.acknowledge)).toHaveCount(0)
  await page.evaluate((code) => window.__mqMock!.admit(code), ticket.code)
  await panel.button(t.orders.cancel.submit, dialog).click()
  await expect(dialog).toContainText(t.errors.tickets_used)
  await expect(dialog).toContainText(panel.count(1, t.orders.cancel.used))
  await expect(panel.button(t.orders.cancel.submit, dialog)).toBeDisabled()
  expect((await panel.read()).tickets.find((x) => x.code === ticket.code)!.status).toBe('used')
  await dialog.getByLabel(t.orders.cancel.acknowledge).check()
  await panel.button(t.orders.cancel.submit, dialog).click()
  await panel.toast(panel.fill(t.orders.cancel.done, { code: ticket.order }))
})

test('a new price shows with its fee and leaves old bookings alone', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const { pitches } = await panel.read()
  const pitch = pitches.find((p) => p.active)!
  const name = pitch.name[panel.lang]
  await panel.button(panel.fill(t.pitches.edit.title, { name })).click()
  const dialog = panel.dialog(panel.fill(t.pitches.edit.title, { name }))
  const price = dialog.getByLabel(t.pitches.edit.price, { exact: true })
  await price.fill('0')
  await panel.button(t.actions.save, dialog).click()
  await expect(dialog.getByText(t.form.invalidMoney)).toBeVisible()
  await price.fill('٣٣٣')
  await dialog.getByRole('switch', { name: t.pitches.active }).click()
  await panel.button(t.actions.save, dialog).click()
  await panel.toast(panel.fill(t.pitches.edit.done, { name }))
  const row = page.getByRole('row').filter({ hasText: name })
  await expect(row).toContainText(panel.money(34965))
  await expect(row).toContainText(t.pitches.inactive)
})

test('the riyal sign stands on the left of every amount and is read out as a word', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/bookings')
  await panel.settled()
  const amounts = page.locator('#main tbody [dir="ltr"]:has(> svg)').filter({ visible: true })
  expect(await amounts.count()).toBeGreaterThan(5)
  const places = await amounts.evaluateAll((all) =>
    all.map((e) => {
      const [sign, digits] = [e.querySelector('svg')!, e.querySelector('bdi')!].map((part) => part.getBoundingClientRect())
      return { left: sign.right <= digits.left, text: e.textContent }
    }),
  )
  for (const { left, text } of places) {
    expect(left).toBe(true)
    expect(text).toMatch(new RegExp(`^[\\d٠-٩.,٫٬]+ ${t.money.currency}$`))
  }
})

test('the history of a booking tells what changed no status', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/bookings')
  const { bookings } = await panel.read()
  const booking = bookings.find((b) => b.status === 'confirmed' && b.start > Date.parse(NOW) + 3_600_000 && b.contact === 'guest' && !b.paid)!
  await panel.go(`/bookings?open=${booking.id}`)
  const details = panel.dialog(t.bookings.panel.title)
  const history = details.locator('section').filter({ has: page.getByRole('heading', { name: t.history }) })
  await expect(history.locator('li').first()).toBeVisible()
  const steps = await history.locator('li').count()

  await panel.button(t.contact.correct, details).click()
  const form = panel.dialog(t.contact.correct)
  await form.getByLabel(t.contact.name, { exact: true }).fill('Nadia Example')
  await form.getByLabel(t.contact.phone, { exact: true }).fill('+201000004321')
  await panel.button(t.contact.submit, form).click()
  await expect(form).toHaveCount(0)
  await panel.button(t.bookings.actions.markPaid, details).click()
  await panel.button(t.bookings.paid.submit, panel.dialog(t.bookings.paid.title)).click()
  await panel.toast(t.bookings.paid.done)
  await page.evaluate((id) => window.__mqMock!.acceptChange(id), booking.id)
  await panel.go('/bookings')
  await expect(details).toHaveCount(0)
  await panel.go(`/bookings?open=${booking.id}`)

  const { events } = t.bookings.panel
  await expect(history.locator('li')).toHaveCount(steps + 3)
  // Newest first, and never which name or number it was.
  for (const [i, text] of [events.changeAccepted, events.paid, events.contactCorrected].entries()) {
    await expect(history.locator('li').nth(i)).toContainText(text)
  }
  await expect(history).not.toContainText('Nadia')
})

test('a chart of money says riyals once, in its title, and keeps its numbers inside the card', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/overview')
  const inWords = panel.lang === 'ar' ? /ر\.س|ريال/ : /SAR|riyal/i
  for (const [address, title] of [
    ['/overview', t.overview.pitches.revenueByDay],
    ['/overview?of=matches', t.overview.matches.revenueByDay],
  ]) {
    await panel.go(address)
    const chart = page.getByRole('figure').filter({ has: page.getByText(title) })
    await expect(chart.locator('figcaption svg')).toHaveCount(1)
    await expect(chart.locator('figcaption')).toContainText(t.money.currency)
    const labels = chart.locator('[data-axis] span')
    for (const text of await labels.allTextContents()) expect(text).not.toMatch(inWords)
    const outside = await chart.evaluate((figure) => {
      const edge = figure.getBoundingClientRect()
      return [...figure.querySelectorAll('[data-axis] span')].filter((label) => {
        const box = label.getBoundingClientRect()
        return box.left < edge.left - 0.5 || box.right > edge.right + 0.5
      }).length
    })
    expect(outside).toBe(0)
  }
})

test('days in the wrong order say so on the field, in the bookings and in the audit log', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/bookings')
  for (const [path, list] of [['/bookings', t.bookings.title], ['/audit', t.audit.title]]) {
    await panel.go(`${path}?from=2026-12-27&to=2026-12-20`)
    const from = page.getByLabel(t.form.from, { exact: true })
    await expect(from).toHaveAccessibleDescription(t.form.datesReversed)
    await expect(from).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText(t.states.empty, { exact: true })).toHaveCount(0)
    await expect(page.getByRole('table')).toHaveCount(0)
    await from.fill('2026-12-10')
    await expect(page.getByText(t.form.datesReversed)).toHaveCount(0)
    await expect(page.getByRole('table', { name: list }).locator('tbody tr').first()).toBeVisible()
  }
})
