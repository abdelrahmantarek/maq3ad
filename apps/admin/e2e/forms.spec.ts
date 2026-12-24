import type { Locator } from '@playwright/test'
import { expect, NOW, test, type Panel } from './support'

/** A form with room for one or two fields, so that a mistake elsewhere is out of sight. */
test.use({ viewport: { width: 390, height: 480 } })

const send = (form: Locator) => form.locator('footer button[type="submit"]')

/** Sends a form as it opens and expects to be taken to the first field that is wrong. */
async function expectFirstMistake(form: Locator) {
  await send(form).click()
  const first = form.locator('[aria-invalid="true"], [data-problem]').first()
  await expect(first).toBeFocused()
  await expect(first).toBeInViewport()
}

/** A confirmed booking without an account that has not started. */
async function guestBooking(panel: Panel) {
  const { bookings } = await panel.read()
  return bookings.find((b) => b.status === 'confirmed' && b.contact === 'guest' && b.start > Date.parse(NOW) + 3_600_000)!
}

test('every form that is refused goes to its first mistake', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/matches')
  const open = async (button: Locator, title: string) => {
    await button.click()
    await expect(panel.dialog(title)).toBeVisible()
    return panel.dialog(title)
  }
  const back = async (form: Locator) => {
    await panel.button(t.actions.cancel, form).click()
    await expect(form).toHaveCount(0)
  }
  const check = async (button: Locator, title: string, ready?: (form: Locator) => Promise<void>) => {
    const form = await open(button, title)
    await ready?.(form)
    await expectFirstMistake(form)
    await back(form)
  }

  await check(panel.button(t.matches.create), t.matches.form.createTitle, (form) => expect(form.locator('input[inputmode="decimal"]')).toHaveCount(4))
  const { matches } = await panel.read()
  const match = matches.find((m) => !m.cancelled && m.kickoff > Date.parse(NOW) + 86_400_000)!
  await panel.go(`/matches/${match.id}`)
  await check(panel.button(t.matches.actions.edit), t.matches.form.editTitle, async (form) => form.locator('input[type="date"]').first().fill(''))
  await check(panel.button(t.matches.actions.cancel), t.matches.cancel.title, (form) => expect(send(form)).toBeEnabled())

  await panel.go(`/bookings?open=${(await guestBooking(panel)).id}`)
  const details = panel.dialog(t.bookings.panel.title)
  await check(panel.button(t.bookings.actions.move, details), t.bookings.move.title)
  await check(panel.button(t.bookings.actions.cancel, details), t.bookings.cancel.title)
  await check(panel.button(t.contact.correct, details), t.contact.correct)
  await check(panel.button(t.bookings.eraseContact.action, details), t.bookings.eraseContact.title)

  await panel.go('/calendar')
  await check(panel.button(t.calendar.newBooking), t.bookings.create.title, (form) => expect(panel.options(t.bookings.create.start, form)).not.toHaveCount(1))
  await panel.go('/staff')
  await check(panel.button(t.staff.add), t.staff.create.title)
  await panel.go('/customers')
  await page.locator('#main :is(tr, li)').filter({ hasText: '@', visible: true }).first().getByRole('button').click()
  await check(panel.button(t.customers.erase.action), t.customers.erase.title)

  const [stadium] = (await panel.read()).stadiums
  await panel.go(`/stadiums/${stadium.id}`)
  await check(panel.button(t.stadiums.page.editDetails), t.stadiums.details.title, async (form) => form.locator('input').last().fill(''))

  await panel.go('/pitches')
  const pitch = await open(panel.button(t.pitches.create.action), t.pitches.create.action)
  await expectFirstMistake(pitch)
  const facility = await open(panel.button(t.pitches.facility.create, pitch), t.pitches.facility.create)
  await expectFirstMistake(facility)
  const area = await open(panel.button(t.pitches.area.create, facility), t.pitches.area.create)
  await expectFirstMistake(area)
  await back(area)
  await back(facility)
  await back(pitch)

  // Peak days are no field of their own: their message takes the focus.
  const existing = (await panel.read()).pitches.find((p) => p.active)!
  const title = panel.fill(t.pitches.edit.title, { name: existing.name[panel.lang] })
  await check(panel.button(title), title, async (form) => {
    await panel.button(t.pitches.edit.addRule, form).click()
    await form.getByRole('group', { name: t.pitches.edit.peak }).last().getByRole('button', { pressed: true }).click()
    await form.getByLabel(t.pitches.edit.price, { exact: true }).scrollIntoViewIfNeeded()
  })
})

test('what the server refuses is shown the same way', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/bookings')
  await panel.go(`/bookings?open=${(await guestBooking(panel)).id}`)
  await panel.button(t.bookings.eraseContact.action, panel.dialog(t.bookings.panel.title)).click()
  const erase = panel.dialog(t.bookings.eraseContact.title)
  await panel.button(t.bookings.eraseContact.reasons[0], erase).click()
  await erase.getByLabel(panel.fill(t.erase.confirmLabel, { word: t.erase.word }), { exact: true }).fill(t.erase.word)
  await erase.getByLabel(t.erase.reason, { exact: true }).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.__mqMock!.failNext('rate_limited', 429))
  await send(erase).click()
  await expect(erase.getByRole('alert')).toBeInViewport()
})

test('a password that is refused by the server puts the keyboard back in its field', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  await panel.button(new RegExp(`^${t.nav.account}`)).click()
  await page.getByRole('menuitem', { name: t.auth.change.action }).click()
  const form = panel.dialog(t.auth.change.title)
  await form.getByLabel(t.auth.change.current, { exact: true }).fill('wrong-pass-9')
  await form.getByLabel(t.auth.change.next, { exact: true }).fill('a-new-pass-77')
  await send(form).click()
  await expect(form.getByText(t.auth.change.wrong)).toBeVisible()
  await expect(form.getByLabel(t.auth.change.current, { exact: true })).toBeFocused()
})

test.describe('changes that are not saved', () => {
  test('are asked about before a form closes, and nothing else is', async ({ page, panel, t }) => {
    await panel.signIn('admin', '/pitches')
    const { pitches } = await panel.read()
    const title = panel.fill(t.pitches.edit.title, { name: pitches.find((p) => p.active)!.name[panel.lang] })
    const form = panel.dialog(title)
    const question = panel.dialog(t.form.unsaved.title)
    const open = async () => {
      await panel.button(title).click()
      await expect(form).toBeVisible()
    }
    const beside = () => page.mouse.click(195, 8)
    const asked = async () => {
      await expect(question).toBeVisible()
      await panel.button(t.form.unsaved.stay, question).click()
      await expect(question).toHaveCount(0)
      await expect(form).toBeVisible()
    }

    // Nothing was changed: it closes at once, also after a look around.
    await open()
    await page.keyboard.press('Escape')
    await expect(form).toHaveCount(0)
    await open()
    await form.getByLabel(t.pitches.edit.price, { exact: true }).click()
    await beside()
    await expect(form).toHaveCount(0)

    // A text, a list, a switch and a pressed choice, in all three ways out.
    await open()
    const price = form.getByLabel(t.pitches.edit.price, { exact: true })
    const before = await price.inputValue()
    await price.fill('333')
    await page.keyboard.press('Escape')
    await asked()
    await expect(price).toHaveValue('333')
    await price.fill(before)
    await panel.choose(t.pitches.form.maxSlots, { index: 0 }, form)
    await beside()
    await asked()
    await panel.button(t.actions.close, form).first().click()
    // Asked again and again it is still there.
    for (let press = 0; press < 5; press++) await page.keyboard.press('Escape')
    await expect(form).toBeVisible()
    if (await question.count()) await panel.button(t.form.unsaved.stay, question).click()
    await panel.button(t.actions.close, form).first().click()
    await panel.button(t.form.unsaved.discard, question).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await open()
    const active = form.getByRole('switch', { name: t.pitches.active })
    await active.click()
    await page.keyboard.press('Escape')
    await asked()
    // Changed back there is nothing to lose.
    await form.getByRole('switch', { name: t.pitches.inactive }).first().click()
    await page.keyboard.press('Escape')
    await expect(form).toHaveCount(0)

    // The form's own way back is a decision.
    await open()
    await form.getByLabel(t.pitches.edit.price, { exact: true }).fill('333')
    await panel.button(t.actions.cancel, form).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('are only what somebody did: what a form loads is not a change', async ({ page, panel, t }) => {
    await panel.signIn('staff', '/bookings')
    await panel.go(`/bookings?open=${(await guestBooking(panel)).id}`)
    await panel.button(t.contact.correct, panel.dialog(t.bookings.panel.title)).click()
    const form = panel.dialog(t.contact.correct)
    await panel.button(t.actions.reveal, form).click()
    await expect(form.getByLabel(t.contact.phone, { exact: true })).not.toHaveValue('')
    await page.keyboard.press('Escape')
    await expect(form).toHaveCount(0)
  })

  test('are kept while a list inside the form opens and closes', async ({ page, panel, t }) => {
    await panel.signIn('staff', '/calendar')
    await panel.button(t.calendar.newBooking).click()
    const form = panel.dialog(t.bookings.create.title)
    await form.getByLabel(t.contact.name, { exact: true }).fill('Sample Person')
    await panel.list(t.bookings.create.pitch, form).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(panel.dialog(t.form.unsaved.title)).toHaveCount(0)
    await expect(form.getByLabel(t.contact.name, { exact: true })).toHaveValue('Sample Person')
  })
})
