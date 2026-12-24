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
