import { expect, NOW, test } from './support'

test('a booking is moved with a held finger and the page still scrolls', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  const { bookings } = await panel.read()
  const now = Date.parse(NOW)
  const booking = bookings.find((b) => b.status === 'confirmed' && b.slots === 1 && b.start > now + 3_600_000 && b.start < now + 8 * 3_600_000)!
  await panel.go(`/calendar?pitch=${booking.pitchId}`)
  const card = page.locator(`[data-item="${booking.id}"]`)
  await expect(page.locator('[data-column]')).toHaveCount(1)
  await card.scrollIntoViewIfNeeded()
  const box = (await card.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const touch = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] })

  // A swipe over the card is a scroll, not a move.
  await send('touchStart', y)
  for (const step of [10, 30, 60]) await send('touchMove', y - step)
  await send('touchEnd')
  await expect(page.locator('[data-ghost]')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // The swipe goes on for a while after the finger has left.
  let last = NaN
  await expect
    .poll(async () => {
      const { y } = (await card.boundingBox())!
      const moved = y - last
      last = y
      return moved
    }, { intervals: [150] })
    .toBe(0)
  await card.scrollIntoViewIfNeeded()
  const again = (await card.boundingBox())!
  const from = again.y + again.height / 2
  await send('touchStart', from)
  await page.waitForTimeout(700)
  await send('touchMove', from + 20)
  await send('touchMove', from + again.height + 8)
  await expect(page.locator('[data-ghost]')).toBeVisible()
  await send('touchEnd')
  await expect(page.locator('[data-ghost]')).toHaveCount(await panel.dialog(t.bookings.move.title).count())
})

test('the same move works from the form, without dragging', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  const { bookings } = await panel.read()
  const booking = bookings.find((b) => b.status === 'confirmed' && b.slots === 1 && b.start > Date.parse(NOW) + 3_600_000)!
  await panel.go(`/bookings?open=${booking.id}`)
  await panel.button(t.bookings.actions.move, panel.dialog(t.bookings.panel.title)).click()
  const dialog = panel.dialog(t.bookings.move.title)
  await expect(panel.options(t.bookings.create.start, dialog)).not.toHaveCount(1)
  await panel.choose(t.bookings.create.start, { index: 1 }, dialog)
  await panel.button(t.bookings.move.reasons[0], dialog).click()
  await panel.button(t.bookings.move.submit, dialog).click()
  await expect(dialog).toHaveCount(0)
  expect((await panel.read()).bookings.find((b) => b.id === booking.id)!.version).toBe(booking.version + 1)
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('every section is one or two taps away', async ({ page, panel, t }) => {
  await panel.signIn('admin')
  const bar = page.getByRole('navigation', { name: t.nav.main })
  await bar.getByRole('link', { name: t.nav.gate, exact: true }).tap()
  await expect(page.getByRole('heading', { level: 1, name: t.gate.title })).toBeVisible()
  await bar.getByRole('button', { name: t.nav.more, exact: true }).tap()
  await page.getByRole('menuitem', { name: t.nav.customers, exact: true }).tap()
  await expect(page.getByRole('heading', { level: 1, name: t.customers.title })).toBeVisible()
  await panel.go('/calendar?view=week')
  await expect(page.locator('[data-column]')).toHaveCount(0)
  await expect(page.getByText(t.calendar.views.week).first()).toBeVisible()
})
