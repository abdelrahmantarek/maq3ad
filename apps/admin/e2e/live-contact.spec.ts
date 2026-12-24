import type { Paged } from '../src/lib/contract'
import { Customer, expect, freeHours, NEEDS_SERVER, requestId, test } from './live'

test.skip(...NEEDS_SERVER)

type Person = { id: string | null; name: string; phoneMasked: string } | null
type Held = { id: string; code: string; version: number; status: string; startsAt: string; note: string | null; customer: Person }
type Entry = { action: string; summary: string | null; subject: { id: string } }

test('the contact of a booking taken by phone is corrected, then erased for good', async ({ page, panel, t, desk, refusals }) => {
  const { pitchId, slots } = await freeHours(1)
  const made = await desk.post<Held>('/pitch-bookings', {
    pitchId, startsAt: slots[0].startsAt, slots: 1, note: 'By phone', paid: false, informedOfPolicies: true, requestId: requestId(),
    customer: { name: 'Sample Player', phone: '+201000001234' },
  })
  const read = () => desk.get<Held>(`/pitch-bookings/${made.id}`)
  await page.goto(`/bookings?open=${made.id}`)
  const details = panel.dialog(t.bookings.panel.title)
  await expect(details).toContainText(made.code)

  // Another desk is faster: refused, and the form keeps what was typed for the next try.
  refusals.add('409 version_conflict')
  await panel.button(t.contact.correct, details).click()
  const form = panel.dialog(t.contact.correct)
  await expect(form).toContainText(t.contact.verify)
  const name = form.getByLabel(t.contact.name, { exact: true })
  const real = await name.isEnabled()
  if (real) {
    await name.fill('Sample Corrected')
    await form.getByLabel(t.contact.phone, { exact: true }).fill('+20 100 000 4321')
  }
  await desk.call('PATCH', `/pitch-bookings/${made.id}/contact`, { name: 'Other Desk', phone: '+201000009876', version: made.version })
  await panel.button(t.contact.submit, form).click()
  await expect(form).toContainText(t.errors.version_conflict)
  await expect(async () => {
    await panel.button(t.contact.submit, form).click({ timeout: 2000 })
    await expect(form).toHaveCount(0, { timeout: 3000 })
  }).toPass()
  const corrected = await read()
  expect([corrected.status, corrected.startsAt]).toEqual([made.status, made.startsAt])
  if (real) {
    expect(corrected.customer!.name).toBe('Sample Corrected')
    await expect(details).toContainText('Sample Corrected')
    await panel.button(t.actions.reveal, details).click()
    await expect(details.locator('a[href^="tel:"]')).toHaveAttribute('href', 'tel:+201000004321')
  }

  // What changed no status is told as well: that it happened and who did it, and nothing of the contact.
  await panel.button(t.bookings.actions.markPaid, details).click()
  await panel.button(t.bookings.paid.submit, panel.dialog(t.bookings.paid.title)).click()
  await panel.toast(t.bookings.paid.done)
  const history = details.locator('section').filter({ has: page.getByRole('heading', { name: t.history }) })
  await expect(history.locator('li').first()).toContainText(t.bookings.panel.events.paid)
  await expect(history.getByText(t.bookings.panel.events.contactCorrected)).toHaveCount(2)
  await expect(history).not.toContainText(/Sample|Other Desk|4321|9876/)

  const { action, title, reasons, done } = t.bookings.eraseContact
  await panel.button(action, details).click()
  const dialog = panel.dialog(title)
  await panel.button(reasons[0], dialog).click()
  await dialog.getByLabel(panel.fill(t.erase.confirmLabel, { word: t.erase.word }), { exact: true }).fill(t.erase.word)
  await panel.button(t.erase.submit, dialog).click()
  await panel.toast(done)
  await expect(details).toContainText(t.customer.anonymous)
  await expect(details.locator('a[href^="tel:"]')).toHaveCount(0)
  await expect(panel.button(t.contact.correct, details)).toHaveCount(0)
  const kept = await read()
  expect([kept.customer, kept.note, kept.status, kept.startsAt]).toEqual([null, null, made.status, made.startsAt])
  await expect(desk.call('PATCH', `/pitch-bookings/${made.id}/contact`, { name: 'X Y', phone: '+201000001234', version: kept.version })).rejects.toThrow('contact_erased')

  // The log says that it happened and why, and never what the details were.
  const { items } = await desk.get<Paged<Entry>>('/audit?pageSize=50')
  const noted = items.filter((e) => e.subject.id === made.id)
  expect(noted.find((e) => e.action === 'pitchBooking.eraseContact')?.summary).toBe(reasons[0])
  expect(JSON.stringify(noted)).not.toMatch(/Sample|Other Desk|4321|9876/)
  await panel.go('/audit?action=pitchBooking.eraseContact')
  await expect(page.locator('#main').getByText(reasons[0], { exact: true }).filter({ visible: true }).first()).toBeVisible()
})

test("a customer's yes to a new time is in the history of the booking", async ({ page, panel, t, desk }) => {
  const { pitchId, slots } = await freeHours(2)
  const customer = await Customer.arrive()
  const booking = await customer.takeHour(pitchId, slots[0].startsAt, true)
  const { version } = await desk.get<Held>(`/pitch-bookings/${booking.id}`)
  await desk.post(`/pitch-bookings/${booking.id}/move`, { startsAt: slots[1].startsAt, reason: 'Floodlights under repair', version, requestId: requestId() })
  await customer.accept(booking.id)
  await page.goto(`/bookings?open=${booking.id}`)
  const history = panel.dialog(t.bookings.panel.title).locator('section').filter({ has: page.getByRole('heading', { name: t.history }) })
  await expect(history.locator('li').first()).toContainText(t.bookings.panel.events.changeAccepted)
  await expect(history.locator('li').first()).toContainText(t.actors.customer)

  // The log names the booking by its code.
  await panel.go('/audit?action=pitchBooking.move')
  await expect(page.locator('#main').getByRole('link', { name: new RegExp(booking.code) }).filter({ visible: true })).toBeVisible()
})

test("a visitor's order is corrected and leads to their file, and only the file erases them", async ({ page, panel, t, desk }) => {
  const customer = await Customer.arrive()
  const { items: matches } = await desk.get<Paged<{ id: string }>>('/matches?status=onSale&pageSize=100')
  const order = await customer.buyTickets(matches.at(-1)!.id, 1)
  await page.goto(`/orders?open=${order.id}`)
  const details = panel.dialog(t.orders.panel.title)
  await panel.button(t.contact.correct, details).click()
  const form = panel.dialog(t.contact.correct)
  // The stored number fills the field once it is shown, so that only the name needs typing.
  await panel.button(t.actions.reveal, form).click()
  const name = form.getByLabel(t.contact.name, { exact: true })
  if (await name.isEnabled()) {
    await expect(form.getByLabel(t.contact.phone, { exact: true })).not.toHaveValue('')
    await name.fill('Sample Corrected')
  }
  await panel.button(t.contact.submit, form).click()
  await panel.toast(t.contact.corrected)
  await expect(details).toContainText((await desk.get<{ customer: Person }>(`/ticket-orders/${order.id}`)).customer!.name)
  await details.getByRole('link', { name: t.customer.file }).click()
  await expect(page).toHaveURL(new RegExp(`/customers/${customer.id}$`))
  await expect(page.getByText(t.customers.rightsText)).toBeVisible()

  const { pitchId, slots } = await freeHours(1)
  const booking = await customer.takeHour(pitchId, slots[0].startsAt, true)
  await panel.go(`/bookings?open=${booking.id}`)
  const held = panel.dialog(t.bookings.panel.title)
  await expect(panel.button(t.contact.correct, held)).toBeVisible()
  await expect(panel.button(t.bookings.eraseContact.action, held)).toHaveCount(0)
  await expect(desk.post(`/pitch-bookings/${booking.id}/erase-contact`, { confirm: 'ERASE', reason: 'Trying the wrong way' })).rejects.toThrow('booking_has_account')
})
