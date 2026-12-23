import { readFile } from 'node:fs/promises'
import { Customer, expect, freeHours, NEEDS_SERVER, test } from './live'

test.skip(...NEEDS_SERVER)

test("a customer's request for their data and for its erasure is carried out", async ({ page, panel, t, desk, refusals }) => {
  const customer = await Customer.arrive()
  const { pitchId, slots } = await freeHours(1)
  const booking = await customer.takeHour(pitchId, slots[0].startsAt, true)

  await page.goto(`/bookings`)
  await page.getByRole('searchbox').fill(booking.code)
  await expect(page.locator('#main').getByText(booking.code)).toHaveCount(1)
  await expect(page).not.toHaveURL(new RegExp(booking.code))

  // A guest is found by what they booked, and their file is one step from there.
  await page.getByRole('button', { name: new RegExp(booking.code) }).click()
  const details = panel.dialog(t.bookings.panel.title)
  await panel.button(t.actions.reveal, details).click()
  await expect(details.locator('a[href^="tel:"]')).toBeVisible()
  await details.getByRole('link', { name: t.customer.file }).click()
  await expect(page).toHaveURL(new RegExp(`/customers/${customer.id}$`))
  await expect(page.getByText(t.customers.rightsText)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(t.customers.unnamed)
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
  await panel.button(t.customers.reveal).click()
  await expect(page.locator('a[href^="tel:"]')).toHaveAttribute('href', `tel:${customer.contact.phone}`)
  const download = page.waitForEvent('download')
  await panel.button(t.customers.export).click()
  const file = await download
  expect(await readFile(await file.path(), 'utf8')).toContain(booking.code)

  await panel.button(t.customers.erase.action).click()
  const dialog = panel.dialog(t.customers.erase.title)
  await panel.button(t.customers.erase.reasons[0], dialog).click()
  await dialog.getByLabel(panel.fill(t.customers.erase.confirmLabel, { word: t.customers.erase.word }), { exact: true }).fill(t.customers.erase.word)
  await panel.button(t.customers.erase.submit, dialog).click()
  await panel.toast(t.customers.erase.done)
  await expect(page).toHaveURL(/\/customers$/)
  // The booking stays as a number without a person, and its hour is free again.
  const kept = await desk.get<{ status: string; customer: { name: string | null; phoneMasked: string | null } | null }>(`/pitch-bookings/${booking.id}`)
  expect(kept.status).toBe('cancelled')
  expect(kept.customer?.phoneMasked ?? null).toBeNull()

  refusals.add('404 not_found')
  await panel.go(`/customers/${customer.id}`)
  await expect(page.getByText(t.errors.not_found)).toBeVisible()

  await panel.go('/audit?action=customer.erase')
  await expect(page.getByText(t.audit.actions['customer.erase']).last()).toBeVisible()
})

test('a guest is found by the whole phone number or its last four digits, and by no other part', async ({ page, panel, t }) => {
  const customer = await Customer.arrive()
  const { pitchId, slots } = await freeHours(1)
  const booking = await customer.takeHour(pitchId, slots[0].startsAt, true)
  const { phone } = customer.contact
  const search = page.getByRole('searchbox')
  const main = page.locator('#main')
  await page.goto('/customers')
  await expect(search).toHaveAccessibleDescription(t.customer.phoneSearch)
  await search.fill(phone.replace('+2', ''))
  const found = main.getByRole('button', { name: new RegExp(customer.contact.name) })
  await expect(found).toHaveCount(1)
  await expect(main).toContainText(phone.slice(-4))
  const show = async (section: 'bookings' | 'customers' | 'orders') => {
    await panel.go(`/${section}`)
    // Until the section is there, the search field on screen is the one of the last section.
    await expect(page.getByRole('heading', { level: 1, name: t[section].title })).toBeVisible()
  }
  await show('bookings')
  for (const typed of [phone, phone.slice(-4)]) {
    await search.fill(typed)
    await expect(main.getByText(booking.code)).toBeVisible()
  }
  for (const section of ['orders', 'customers', 'bookings'] as const) {
    await show(section)
    await search.fill(phone.slice(-5))
    await expect(page.getByText(t.states.empty, { exact: true })).toBeVisible()
  }
})

test('the last active admin cannot be shut out', async ({ page, panel, t, desk, refusals }) => {
  type Staff = { id: string; name: string; email: string; role: string; active: boolean }
  const name = 'Sample Admin'
  const { staff } = await desk.post<{ staff: Staff }>('/staff', { name, email: `e2e-${Date.now()}@maq3ad.test`, role: 'admin' })
  await page.goto('/staff')
  const row = page.locator('#main').getByRole('row').or(page.locator('#main li')).filter({ hasText: staff.email })
  await row.getByRole('button').click()
  await page.getByRole('menuitem', { name: t.staff.actions.deactivate }).click()
  await panel.button(t.staff.actions.deactivate, panel.dialog()).click()
  await expect(row).toContainText(t.staff.inactive)

  const all = await desk.get<Staff[]>('/staff')
  const admins = all.filter((s) => s.role === 'admin' && s.active)
  if (admins.length === 1) {
    refusals.add('409 last_admin')
    await expect(desk.call('PATCH', `/staff/${admins[0].id}`, { role: 'staff' })).rejects.toThrow('last_admin')
  }
})
