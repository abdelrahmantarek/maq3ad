import { expect, test, type Panel } from './support'

/** The window that books for a customer: selects and a phone inside a dialog. */
async function bookingForm(panel: Panel) {
  const { t } = panel
  await panel.signIn('staff', '/calendar')
  await panel.button(t.calendar.newBooking).click()
  const form = panel.dialog(t.bookings.create.title)
  await expect(panel.options(t.bookings.create.start, form)).not.toHaveCount(1)
  return form
}

test('a list opens above the window it stands in and Escape closes the list alone', async ({ page, panel, t, isMobile }) => {
  const form = await bookingForm(panel)
  const button = panel.list(t.bookings.create.pitch, form)
  await button.click()
  const list = page.getByRole('listbox', { name: t.bookings.create.pitch, exact: true })
  const row = list.getByRole('option', { selected: true })
  await expect(row).toBeInViewport()
  // On top of everything at its own place, not cut off by the window behind it.
  expect(await row.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  })).toBe(true)
  await expect(panel.dialog(t.bookings.create.pitch)).toHaveCount(isMobile ? 1 : 0)
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(form).toBeVisible()
  await expect(button).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(form).toHaveCount(0)
})

test('the keyboard alone chooses', async ({ page, panel, t, isMobile }) => {
  test.skip(isMobile, 'a phone has no keyboard until something is typed')
  const form = await bookingForm(panel)
  const pitch = panel.list(t.bookings.create.pitch, form)
  const second = (await panel.options(t.bookings.create.pitch, form).nth(1).getAttribute('value'))!
  await pitch.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await panel.chosen(t.bookings.create.pitch, second, form)
  await expect(pitch).toBeFocused()
  await expect(form).toBeVisible()
})

test('a long list is searched before it is chosen from', async ({ page, panel, t, isMobile }) => {
  await panel.signIn('admin', '/audit')
  const button = panel.list(t.audit.action)
  await button.click()
  const search = page.getByRole('combobox', { name: t.actions.search, exact: true })
  // On a phone the list stays in view until somebody asks for the keyboard.
  if (isMobile) await expect(search).not.toBeFocused()
  else await expect(search).toBeFocused()
  await search.fill('zz')
  await expect(page.getByText(t.states.empty, { exact: true })).toBeVisible()
  await search.fill(t.audit.actions['staff.signIn'])
  await page.keyboard.press('Enter')
  await panel.chosen(t.audit.action, 'staff.signIn')
  await expect(page).toHaveURL(/action=staff\.signIn/)
  await expect(button).toContainText(t.audit.actions['staff.signIn'])
})

test('a phone number takes its country from the list or from what is typed', async ({ page, panel, t }) => {
  const form = await bookingForm(panel)
  const phone = form.getByLabel(t.contact.phone, { exact: true })
  const country = form.getByRole('button', { name: new RegExp(`^${t.phone.country}: `) })
  await expect(country).toContainText('+966')
  await country.click()
  const search = page.getByRole('combobox', { name: t.phone.search, exact: true })
  const rows = page.getByRole('listbox', { name: t.phone.country, exact: true }).getByRole('option')
  await expect(rows.nth(1)).toHaveAttribute('data-value', 'EG')
  // By name in either language, whatever the language of the panel, and by code.
  for (const typed of ['الأردن', 'الاردن', 'jordan', '+962', '٩٦٢']) {
    await search.fill(typed)
    await expect(rows).toHaveCount(1)
    await expect(rows).toHaveAttribute('data-value', 'JO')
  }
  await rows.click()
  await expect(country).toContainText('+962')
  await expect(phone).toBeFocused()

  await phone.fill('+20 100 000 7788')
  await expect(country).toContainText('+20')
  await phone.blur()
  await expect(phone).toHaveValue(/^0100?[ \d]*7788$/)
  await form.getByLabel(t.contact.name, { exact: true }).fill('Test Player')
  await form.getByLabel(t.bookings.create.informed, { exact: true }).check()
  await panel.choose(t.bookings.create.start, { index: 1 }, form)
  await panel.button(t.bookings.create.submit, form).click()
  await expect(form).toHaveCount(0)
  const details = panel.dialog(t.bookings.panel.title)
  await panel.button(t.actions.reveal, details).click()
  await expect(details.getByRole('link', { name: '+20 100 000 7788', exact: true })).toHaveAttribute('href', 'tel:+201000007788')
})

test('a sheet closes from its button and beside it', async ({ page, panel, t, isMobile }) => {
  test.skip(!isMobile, 'a wide screen shows the list under the field')
  const form = await bookingForm(panel)
  const sheet = panel.dialog(t.bookings.create.pitch)
  const button = panel.list(t.bookings.create.pitch, form)
  await button.tap()
  await panel.button(t.actions.close, sheet).tap()
  await expect(sheet).toHaveCount(0)
  await button.tap()
  await expect(sheet).toBeVisible()
  await page.touchscreen.tap(195, 40)
  await expect(sheet).toHaveCount(0)
  await expect(form).toBeVisible()
})

test('a form that is sent with a mistake out of sight goes to the field', async ({ panel, t }) => {
  await panel.signIn('admin', '/matches')
  await panel.button(t.matches.create).click()
  const form = panel.dialog(t.matches.form.createTitle)
  const prices = form.locator('input[inputmode="decimal"]')
  await expect(prices).toHaveCount(4)
  // The end of a long form, where the button that sends it is pressed from.
  await prices.last().scrollIntoViewIfNeeded()
  await panel.button(t.matches.form.createSubmit, form).click()
  const home = panel.list(t.matches.form.home, form)
  await expect(home).toBeFocused()
  await expect(home).toBeInViewport()
  // A date that is missing is said under the date alone, not as a sales window that is wrong.
  await expect(form.getByText(t.matches.form.window)).toHaveCount(0)
})

test('a mistake that no field carries is brought into sight', async ({ panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const pitch = (await panel.read()).pitches.find((p) => p.active)!
  const title = panel.fill(t.pitches.edit.title, { name: pitch.name[panel.lang] })
  await panel.button(title).click()
  const form = panel.dialog(title)
  await panel.button(t.pitches.edit.addRule, form).click()
  // A peak time without a day, and then back to the top of the form.
  const days = form.getByRole('group', { name: t.pitches.edit.peak }).last().getByRole('button', { pressed: true })
  await days.first().click()
  await expect(days).toHaveCount(0)
  await form.getByLabel(t.pitches.edit.price, { exact: true }).scrollIntoViewIfNeeded()
  await panel.button(t.actions.save, form).click()
  await expect(form.getByText(t.pitches.edit.pickDays)).toBeInViewport()
})
