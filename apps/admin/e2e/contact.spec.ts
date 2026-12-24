import { expect, NOW, test, type Panel } from './support'

const PHONE = '+201000004321'

/** Confirmed bookings that have not started, by whether an account is behind them. */
async function upcoming(panel: Panel, contact: 'guest' | 'account') {
  const { bookings, pitches } = await panel.read()
  const found = bookings.filter((b) => b.status === 'confirmed' && b.start > Date.parse(NOW) + 3_600_000 && b.contact === contact)
  expect(found.length).toBeGreaterThan(0)
  return { booking: found[0], pitches }
}

test('staff correct the contact of a booking after checking who is asking', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/bookings')
  const before = (await panel.read()).audit.length
  const { booking } = await upcoming(panel, 'guest')
  await panel.go(`/bookings?open=${booking.id}`)
  const details = panel.dialog(t.bookings.panel.title)
  await expect(details).toContainText(booking.code)
  await expect(panel.button(t.bookings.eraseContact.action, details)).toHaveCount(0)
  // A number on screen before the correction must be gone after it.
  await panel.button(t.actions.reveal, details).click()
  const old = (await details.locator('a[href^="tel:"]').textContent())!

  await panel.button(t.contact.correct, details).click()
  const form = panel.dialog(t.contact.correct)
  await expect(form).toContainText(t.contact.verify)
  const name = form.getByLabel(t.contact.name, { exact: true })
  const phone = form.getByLabel(t.contact.phone, { exact: true })
  await expect(phone).toHaveValue('')
  await panel.button(t.contact.submit, form).click()
  await expect(form.getByText(t.form.invalidPhone)).toBeVisible()
  await panel.button(t.actions.reveal, form).click()
  // The stored number stands in the field as its country writes it, beside the country's code.
  const digits = old.replace('+20', '0').replace(/ /g, '')
  await expect(phone).toHaveValue(new RegExp(`^${[...digits].join(' ?')}$`))
  await name.fill('Sample Corrected')
  await phone.fill('٠١٠٠ ٠٠٠ ٤٣٢١')

  await page.evaluate((id) => window.__mqMock!.touchBooking(id), booking.id)
  await panel.button(t.contact.submit, form).click()
  await expect(form).toContainText(t.errors.version_conflict)
  await expect(name).toHaveValue('Sample Corrected')
  await panel.settled()
  await panel.button(t.contact.submit, form).click()
  await panel.toast(t.contact.corrected)
  await expect(form).toHaveCount(0)
  await expect(details).toContainText('Sample Corrected')
  await expect(details).toContainText(PHONE.slice(-4))
  await expect(details).not.toContainText(old)

  const noted = (await panel.read()).audit.slice(before).filter((a) => a.action === 'pitchBooking.correctContact')
  expect(noted).toEqual([{ action: 'pitchBooking.correctContact', summary: null }])
})

test('an admin erases the contact of a booking without an account', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/bookings')
  const details = panel.dialog(t.bookings.panel.title)
  const erase = t.bookings.eraseContact
  const member = (await upcoming(panel, 'account')).booking
  await panel.go(`/bookings?open=${member.id}`)
  await expect(details).toContainText(member.code)
  await expect(panel.button(t.contact.correct, details)).toBeVisible()
  await expect(panel.button(erase.action, details)).toHaveCount(0)

  const { booking } = await upcoming(panel, 'guest')
  await panel.go(`/bookings?open=${booking.id}`)
  await expect(details).toContainText(booking.code)
  await panel.button(erase.action, details).click()
  const dialog = panel.dialog(erase.title)
  const reason = dialog.getByLabel(t.erase.reason, { exact: true })
  const word = dialog.getByLabel(panel.fill(t.erase.confirmLabel, { word: t.erase.word }), { exact: true })
  await reason.fill('ab')
  await panel.button(t.erase.submit, dialog).click()
  await expect(dialog.getByText(t.form.reasonRequired)).toBeVisible()
  await expect(dialog.getByText(t.erase.mismatch)).toBeVisible()
  await panel.button(erase.reasons[0], dialog).click()
  await word.fill(t.erase.word)
  await panel.button(t.erase.submit, dialog).click()
  await panel.toast(erase.done)
  await expect(dialog).toHaveCount(0)
  await expect(details).toContainText(t.customer.anonymous)
  await expect(panel.button(t.contact.correct, details)).toHaveCount(0)
  await expect(panel.button(t.actions.reveal, details)).toHaveCount(0)
  const kept = (await panel.read()).bookings.find((b) => b.id === booking.id)!
  expect([kept.status, kept.start, kept.contact]).toEqual(['confirmed', booking.start, 'none'])

  // What somebody typed reads as a reason; what the server notes says that it is technical.
  await panel.go('/audit?action=pitchBooking.eraseContact')
  const entry = page.locator('#main').getByText(erase.reasons[0], { exact: true }).filter({ visible: true })
  await expect(entry).toBeVisible()
  await panel.go('/audit?action=pitchBooking.create')
  const note = page.locator('#main code').filter({ visible: true }).first()
  await expect(note).toHaveText(/^[\w-]+ \d{4}-\d\d-\d\d \d\d:\d\d to /)
  await expect(note).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('#main').getByText(t.audit.technical).filter({ visible: true }).first()).toBeVisible()
})

test('staff correct the contact of a ticket order', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/orders?status=confirmed')
  const before = (await panel.read()).audit.length
  await page.locator('#main tbody tr').first().getByRole('button').click()
  const details = panel.dialog(t.orders.panel.title)
  await panel.button(t.contact.correct, details).click()
  const form = panel.dialog(t.contact.correct)
  await form.getByLabel(t.contact.name, { exact: true }).fill('Sample Corrected')
  await form.getByLabel(t.contact.phone, { exact: true }).fill('+20 100 000 4321')
  await panel.button(t.contact.submit, form).click()
  await panel.toast(t.contact.corrected)
  await expect(details).toContainText('Sample Corrected')
  await expect(details).toContainText(PHONE.slice(-4))
  expect((await panel.read()).audit.slice(before).map((a) => a.action)).toContain('ticketOrder.correctContact')
})

test('a demo says that it keeps sample details', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/bookings')
  const { booking } = await upcoming(panel, 'guest')
  await page.evaluate(() => window.__mqMock!.setDemo(true))
  await page.goto(`/bookings?open=${booking.id}`)
  await panel.button(t.contact.correct, panel.dialog(t.bookings.panel.title)).click()
  const form = panel.dialog(t.contact.correct)
  await expect(form).toContainText(t.contact.demoNote)
  await expect(form.getByLabel(t.contact.name, { exact: true })).toBeDisabled()
  await panel.button(t.contact.submit, form).click()
  await expect(panel.dialog(t.bookings.panel.title)).toContainText(t.contact.demoName)
})

test('moving offers pitches of the same sport and says that nobody is told', async ({ panel, t }) => {
  await panel.signIn('staff', '/bookings')
  for (const contact of ['guest', 'account'] as const) {
    const { booking, pitches } = await upcoming(panel, contact)
    await panel.go(`/bookings?open=${booking.id}`)
    const details = panel.dialog(t.bookings.panel.title)
    await expect(details).toContainText(booking.code)
    await panel.button(t.bookings.actions.move, details).click()
    const form = panel.dialog(t.bookings.move.title)
    await expect(form).toContainText(contact === 'guest' ? t.bookings.move.tellNoAccount : t.bookings.move.tell)
    await expect(form).toContainText(contact === 'guest' ? t.form.reasonStaffOnly : t.form.reasonHint)
    const sport = pitches.find((p) => p.id === booking.pitchId)!.sport
    const same = pitches.filter((p) => p.sport === sport).map((p) => p.id)
    const options = panel.options(t.bookings.create.pitch, form)
    await expect(options).toHaveCount(same.length)
    const offered = await options.evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value))
    expect(offered.sort()).toEqual(same.sort())
    await panel.button(t.actions.cancel, form).click()
    await expect(form).toHaveCount(0)
  }
})
