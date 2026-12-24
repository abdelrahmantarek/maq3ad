import type { Locator } from '@playwright/test'
import { HOUR, localDate, localMinutes, MINUTE, timeText, toInstant } from '../src/lib/time'
import { expect, NOW, test, TODAY, TOMORROW, type Panel } from './support'

const zone = 'Africa/Cairo'
const clock = (at: number) => timeText(localMinutes(at, zone))

type Booking = Awaited<ReturnType<Panel['read']>>['bookings'][number]

const card = (panel: Panel, id: string) => panel.page.locator(`[data-item="${id}"]`)
const column = (panel: Panel, pitchId: string, date = TODAY) => panel.page.locator(`[data-column="${pitchId}|${date}"]`)
const slot = (panel: Panel, pitchId: string, at: number, date = TODAY) => column(panel, pitchId, date).locator(`[data-slot="${clock(at)}"]`)

/** A paid booking later today, and free hours in the same pitch and in another one. */
async function scene(panel: Panel, slots = 1) {
  const { bookings, pitches } = await panel.read()
  const sportOf = (id: string) => pitches.find((p) => p.id === id)!.sport
  const from = Date.parse(NOW) + HOUR
  const until = toInstant(TODAY, 22 * 60, zone)
  const today = bookings.filter((b) => b.status === 'confirmed' && b.start >= from && b.end <= until && b.slots === slots)
  const free = await panel.page.locator('[data-slot]').evaluateAll((all) =>
    all.map((e) => ({ pitchId: e.closest('[data-column]')!.getAttribute('data-column')!.split('|')[0], time: e.getAttribute('data-slot')! })),
  )
  const starts = (pitchId: string) =>
    free
      .filter((s) => s.pitchId === pitchId)
      .map((s) => toInstant(TODAY, Number(s.time.slice(0, 2)) * 60, zone))
      .filter((at) => at >= from && at < until)
  for (const booking of today) {
    const other = free.map((s) => s.pitchId).find((id) => id !== booking.pitchId && sportOf(id) === sportOf(booking.pitchId) && starts(id).length > 1)
    if (starts(booking.pitchId).length > 0 && other) {
      const foreign = free.map((s) => s.pitchId).find((id) => sportOf(id) !== sportOf(booking.pitchId) && starts(id).length > 0)!
      return { booking, near: starts(booking.pitchId)[0], other: { pitchId: other, starts: starts(other) }, foreign: { pitchId: foreign, starts: starts(foreign) } }
    }
  }
  throw new Error('The seed has no booking to move')
}

const middle = async (target: Locator) => {
  const box = await target.boundingBox()
  if (!box) throw new Error('Not on screen')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function dragTo(panel: Panel, booking: Booking, target: Locator, release = true) {
  const { mouse } = panel.page
  const from = await middle(card(panel, booking.id))
  const to = await middle(target)
  await mouse.move(from.x, from.y)
  await mouse.down()
  await mouse.move(from.x + 12, from.y + 4, { steps: 3 })
  await mouse.move(to.x, to.y, { steps: 12 })
  await expect(panel.page.locator('[data-ghost]')).toBeVisible()
  if (release) await mouse.up()
}

test.beforeEach(async ({ panel }) => {
  await panel.signIn('admin')
  await expect(panel.page.locator('[data-slot]').first()).toBeVisible()
})

test('a day shows every pitch, moves by day and comes back to today', async ({ page, panel, t }) => {
  const { pitches } = await panel.read()
  await expect(page.locator('[data-column]')).toHaveCount(pitches.length)
  await panel.button(t.calendar.next.day).click()
  await expect(page).toHaveURL(new RegExp(`date=${TOMORROW}`))
  await expect(page.locator(`[data-column$="|${TOMORROW}"]`)).toHaveCount(pitches.length)
  await panel.button(t.calendar.today).click()
  await expect(page.locator(`[data-column$="|${TODAY}"]`)).toHaveCount(pitches.length)
  const { id } = pitches[0].facility
  await page.getByLabel(t.calendar.facility, { exact: true }).selectOption(id)
  await expect(page.locator('[data-column]')).toHaveCount(pitches.filter((p) => p.facility.id === id).length)
})

test('a week starts on Saturday and a month leads to its days', async ({ page, panel, t }) => {
  await panel.go(`/calendar?date=2026-12-29`)
  await panel.button(t.calendar.views.week).click()
  await expect(page.locator('[data-column]')).toHaveCount(7)
  await expect(page.locator('[data-column]').first()).toHaveAttribute('data-column', /\|2026-12-26$/)
  await expect(page.locator('[data-column]').last()).toHaveAttribute('data-column', /\|2027-01-01$/)
  await panel.button(t.calendar.views.month).click()
  await expect(page.getByText(t.calendar.month.busiest)).toBeVisible()
  await panel.button(t.calendar.next.month).click()
  await expect(page).toHaveURL(/date=2027-01/)
  await page.locator('[data-day="2027-01-12"]').click()
  await expect(page).toHaveURL(/date=2027-01-12/)
  await expect(page.locator('[data-column$="|2027-01-12"]').first()).toBeVisible()
})

test('staff book for a customer and the server sets the price', async ({ page, panel, t }) => {
  const { other } = await scene(panel)
  const at = other.starts[0]
  await slot(panel, other.pitchId, at).click()
  await page.getByRole('menuitem', { name: t.calendar.slotMenu.book }).click()
  const dialog = panel.dialog(t.bookings.create.title)
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog.getByText(t.form.required)).toBeVisible()
  await expect(dialog.getByText(t.form.invalidPhone)).toBeVisible()
  await expect(dialog.getByText(t.bookings.create.informedRequired)).toBeVisible()
  await dialog.getByLabel(t.contact.name, { exact: true }).fill('Test Player')
  await dialog.getByLabel(t.contact.phone, { exact: true }).fill('٠١٠٠٠٠٠٧٧٨٨')
  await dialog.getByLabel(t.bookings.create.paid, { exact: true }).check()
  await dialog.getByLabel(t.bookings.create.informed, { exact: true }).check()
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog).toHaveCount(0)
  const made = (await panel.read()).bookings.find((b) => b.pitchId === other.pitchId && b.start === at && b.status === 'confirmed')
  expect(made).toBeTruthy()
  await panel.toast(new RegExp(made!.code))
  await expect(card(panel, made!.id)).toContainText('Test Player')
  const details = panel.dialog(t.bookings.panel.title)
  await expect(details).toContainText(made!.code)
  await expect(details).toContainText('7788')
  await expect(details).not.toContainText('01000007788')
  await panel.button(t.actions.reveal, details).click()
  await expect(details.getByRole('link', { name: /7788/ })).toBeVisible()
  expect((await panel.read()).audit.map((a) => a.action)).toEqual(expect.arrayContaining(['pitchBooking.create', 'pitchBooking.revealPhone']))
  await expect(page).not.toHaveURL(/Test|7788/)
})

test('an hour taken meanwhile is refused with its reason and nothing is booked twice', async ({ page, panel, t }) => {
  const { other } = await scene(panel)
  await slot(panel, other.pitchId, other.starts[0]).click()
  await page.getByRole('menuitem', { name: t.calendar.slotMenu.book }).click()
  const dialog = panel.dialog(t.bookings.create.title)
  await dialog.getByLabel(t.contact.name, { exact: true }).fill('Test Player')
  await dialog.getByLabel(t.contact.phone, { exact: true }).fill('01000007788')
  await dialog.getByLabel(t.bookings.create.informed, { exact: true }).check()
  await page.evaluate(([id, at]) => window.__mqMock!.bookFromSite(id as string, at as number), [other.pitchId, other.starts[0]])
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog.getByText(t.errors.slot_unavailable)).toBeVisible()
  await expect(dialog.getByLabel(t.contact.name, { exact: true })).toHaveValue('Test Player')
  // The answer is lost on the way back; pressing again must find the first booking, not make a second.
  await dialog.getByLabel(t.bookings.create.start, { exact: true }).selectOption({ label: panel.time(other.starts[1]) })
  const before = (await panel.read()).bookings.length
  await page.evaluate(() => window.__mqMock!.failNext('network_error', 0, true))
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog.getByText(t.errors.network_error)).toBeVisible()
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog).toHaveCount(0)
  expect((await panel.read()).bookings.length).toBe(before + 1)
})

test('dragging moves a booking to another pitch after a reason is given', async ({ panel, t }) => {
  const { booking, other } = await scene(panel)
  const at = other.starts[1]
  await dragTo(panel, booking, slot(panel, other.pitchId, at), false)
  await expect(panel.page.locator('[data-ghost]')).toHaveAttribute('data-ghost', 'ok')
  await panel.page.mouse.up()
  const dialog = panel.dialog(t.bookings.move.title)
  await expect(dialog).toContainText(panel.time(at))
  await panel.button(t.bookings.move.submit, dialog).click()
  await expect(dialog.getByText(t.form.reasonRequired)).toBeVisible()
  await panel.button(t.bookings.move.reasons[0], dialog).click()
  await panel.button(t.bookings.move.submit, dialog).click()
  await expect(dialog).toHaveCount(0)
  await expect(column(panel, other.pitchId).locator(`[data-item="${booking.id}"]`)).toBeVisible()
  const moved = (await panel.read()).bookings.find((b) => b.id === booking.id)!
  expect([moved.pitchId, moved.start]).toEqual([other.pitchId, at])
})

test('a move the server refuses puts the booking back', async ({ page, panel, t }) => {
  const { booking, other } = await scene(panel)
  const at = other.starts[0]
  await dragTo(panel, booking, slot(panel, other.pitchId, at))
  const dialog = panel.dialog(t.bookings.move.title)
  await panel.button(t.bookings.move.reasons[1], dialog).click()
  await page.evaluate(([id, start]) => window.__mqMock!.bookFromSite(id as string, start as number), [other.pitchId, at])
  await panel.button(t.bookings.move.submit, dialog).click()
  await panel.toast(new RegExp(t.errors.slot_unavailable))
  await expect(dialog).toHaveCount(0)
  await expect(column(panel, booking.pitchId).locator(`[data-item="${booking.id}"]`)).toBeVisible()
  const kept = (await panel.read()).bookings.find((b) => b.id === booking.id)!
  expect([kept.pitchId, kept.start, kept.version]).toEqual([booking.pitchId, booking.start, booking.version])
})

test('a taken hour shows it cannot take the booking, and Escape drops it', async ({ page, panel, t }) => {
  const { booking, near, other, foreign } = await scene(panel)
  // Somebody takes a free hour of the same pitch on the site; the board shows it with its next reading.
  const code = await page.evaluate(([id, start]) => window.__mqMock!.bookFromSite(id as string, start as number), [booking.pitchId, near])
  const taken = (await panel.read()).bookings.find((b) => b.code === code)!
  await expect(card(panel, taken.id)).toBeVisible({ timeout: 20_000 })
  await dragTo(panel, booking, card(panel, taken.id), false)
  await expect(page.locator('[data-ghost]')).toHaveAttribute('data-ghost', 'unavailable')
  await page.mouse.up()
  await panel.toast(t.calendar.drag.unavailable)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await dragTo(panel, booking, slot(panel, foreign.pitchId, foreign.starts[0]), false)
  await expect(page.locator('[data-ghost]')).toHaveAttribute('data-ghost', 'sport')
  await page.mouse.up()
  await panel.toast(t.calendar.drag.sport)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await dragTo(panel, booking, slot(panel, other.pitchId, other.starts[0]), false)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ghost]')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await panel.read()).bookings.find((b) => b.id === booking.id)!.version).toBe(booking.version)
})

test('the keyboard alone reaches, moves and opens a booking', async ({ page, panel, t }) => {
  const { booking, near } = await scene(panel)
  // One tab stop leads into the board, the arrows do the rest.
  await expect(page.locator('[data-nav][tabindex="0"]')).toHaveCount(1)
  await page.locator('[data-nav][tabindex="0"]').focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[data-nav]:focus')).toHaveCount(1)
  await card(panel, booking.id).focus()
  await page.keyboard.press('m')
  const dialog = panel.dialog(t.bookings.move.title)
  await dialog.getByLabel(t.bookings.create.start, { exact: true }).selectOption({ label: panel.time(near) })
  await dialog.getByLabel(t.form.reason, { exact: true }).fill('Moved by keyboard')
  await panel.button(t.bookings.move.submit, dialog).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  expect((await panel.read()).bookings.find((b) => b.id === booking.id)!.start).toBe(near)
  await card(panel, booking.id).focus()
  await page.keyboard.press('Enter')
  await expect(panel.dialog(t.bookings.panel.title)).toContainText(booking.code)
  await page.keyboard.press('Escape')
  await expect(panel.dialog(t.bookings.panel.title)).toHaveCount(0)
})

test('time is blocked and freed, but never over a live booking', async ({ page, panel, t }) => {
  const { other, booking } = await scene(panel)
  const at = other.starts[0]
  await slot(panel, other.pitchId, at).click()
  await page.getByRole('menuitem', { name: t.calendar.slotMenu.block }).click()
  const dialog = panel.dialog(t.calendar.block.title)
  await panel.button(t.calendar.block.submit, dialog).click()
  await expect(dialog.getByText(t.form.reasonRequired)).toBeVisible()
  await panel.button(t.calendar.block.reasons[0], dialog).click()
  await panel.button(t.calendar.block.submit, dialog).click()
  await panel.toast(t.calendar.block.done)
  const blocked = column(panel, other.pitchId).getByRole('button', { name: new RegExp(`${t.calendar.states.block}.*${panel.time(at)}`) })
  await blocked.click()
  await page.getByRole('menuitem', { name: t.calendar.block.remove }).click()
  await panel.button(t.calendar.block.remove, panel.dialog()).click()
  await expect(slot(panel, other.pitchId, at)).toBeVisible()

  // A booking arrives while the form is open: the refusal names it.
  await slot(panel, booking.pitchId, (await scene(panel)).near).click()
  await page.getByRole('menuitem', { name: t.calendar.slotMenu.block }).click()
  const { near } = await scene(panel)
  const code = await page.evaluate(([id, start]) => window.__mqMock!.bookFromSite(id as string, start as number), [booking.pitchId, near])
  await panel.button(t.calendar.block.reasons[1], panel.dialog(t.calendar.block.title)).click()
  await panel.button(t.calendar.block.submit, panel.dialog(t.calendar.block.title)).click()
  await expect(panel.dialog(t.calendar.block.title)).toContainText(code)
})

test('cancelling asks for a reason and says what is refunded', async ({ panel, t }) => {
  const { booking } = await scene(panel)
  await card(panel, booking.id).click()
  const details = panel.dialog(t.bookings.panel.title)
  await panel.button(t.bookings.actions.cancel, details).click()
  const dialog = panel.dialog(t.bookings.cancel.title)
  const submit = panel.button(/./, dialog.locator('footer')).last()
  await submit.click()
  await expect(dialog.getByText(t.form.reasonRequired)).toBeVisible()
  await panel.button(t.bookings.cancel.reasons[0], dialog).click()
  await submit.click()
  await panel.toast(panel.fill(t.bookings.cancel.done, { code: booking.code }))
  await expect(details).toContainText(t.bookings.statuses.cancelled)
  await expect(card(panel, booking.id)).toHaveCount(0)
  await expect(slot(panel, booking.pitchId, booking.start)).toBeVisible()
})

test('a change made at another desk is not overwritten', async ({ page, panel, t }) => {
  const { booking } = await scene(panel)
  await card(panel, booking.id).click()
  const details = panel.dialog(t.bookings.panel.title)
  await panel.button(t.bookings.actions.cancel, details).click()
  const dialog = panel.dialog(t.bookings.cancel.title)
  await panel.button(t.bookings.cancel.reasons[0], dialog).click()
  await page.evaluate((id) => window.__mqMock!.touchBooking(id), booking.id)
  await panel.button(/./, dialog.locator('footer')).last().click()
  await expect(dialog.getByText(t.errors.version_conflict)).toBeVisible()
  expect((await panel.read()).bookings.find((b) => b.id === booking.id)!.status).toBe('confirmed')
})

test('the details of a hold follow when its time runs out', async ({ page, panel, t }) => {
  const held = (await panel.read()).bookings.find((b) => b.status === 'held')!
  await panel.go(`/calendar?date=${localDate(held.start, zone)}&booking=${held.id}`)
  const details = panel.dialog(t.bookings.panel.title)
  await expect(details).toContainText(t.bookings.statuses.held)
  await page.clock.fastForward('15:00')
  await expect(details).toContainText(t.bookings.statuses.expired)
  await expect(card(panel, held.id)).toHaveCount(0)
})

test('whether they came is recorded from the start of a booking until a day after its end', async ({ page, panel, t }) => {
  const now = Date.parse(NOW)
  const { bookings } = await panel.read()
  const next = bookings.filter((b) => b.status === 'confirmed' && b.start > now).sort((a, b) => a.start - b.start)[0]
  await panel.go(`/calendar?date=${localDate(next.start, zone)}&booking=${next.id}`)
  const details = panel.dialog(t.bookings.panel.title)
  const { complete, noShow } = t.bookings.actions
  const until = panel.fill(t.bookings.panel.attendBy, { time: panel.time(next.end + 24 * HOUR, 'dateTime') })
  await expect(details).toContainText(next.code)
  await expect(panel.button(noShow, details)).toHaveCount(0)
  await page.clock.fastForward(next.start - now + 5 * MINUTE)
  await expect(panel.button(noShow, details)).toBeVisible()
  await expect(panel.button(complete, details)).toBeVisible()
  await expect(details).toContainText(until)

  // It completes by itself at its end, and staff can still say that nobody came.
  await page.clock.fastForward(next.end - next.start)
  await expect(details).toContainText(t.bookings.statuses.completed)
  await expect(details).toContainText(until)
  await panel.button(noShow, details).click()
  await panel.button(t.bookings.noShowConfirm.submit).click()
  await panel.toast(t.bookings.attended.noShow)
  await expect(details).toContainText(t.bookings.statuses.noShow)
  await expect(panel.button(noShow, details)).toHaveCount(0)
  await expect(panel.button(complete, details)).toHaveCount(0)
})

test('attendance is recorded once, and not after its time', async ({ page, panel, t }) => {
  const now = Date.parse(NOW)
  const recent = (await panel.read()).bookings
    .filter((b) => b.status === 'completed' && b.end + 24 * HOUR > now + HOUR)
    .sort((a, b) => a.end - b.end)
  expect(recent.length).toBeGreaterThan(1)
  const details = panel.dialog(t.bookings.panel.title)
  const { complete, noShow } = t.bookings.actions

  await panel.go(`/calendar?date=${localDate(recent[1].start, zone)}&booking=${recent[1].id}`)
  await panel.button(complete, details).click()
  await panel.toast(t.bookings.attended.completed)
  await expect(panel.button(noShow, details)).toHaveCount(0)
  await expect(details.getByRole('listitem').first()).toContainText(t.bookings.attended.completed)

  await panel.go(`/calendar?date=${localDate(recent[0].start, zone)}&booking=${recent[0].id}`)
  await expect(panel.button(noShow, details)).toBeVisible()
  await page.clock.fastForward(recent[0].end + 24 * HOUR - now + 5000)
  await expect(panel.button(noShow, details)).toHaveCount(0)
  await expect(details).toContainText(t.bookings.statuses.completed)
})
