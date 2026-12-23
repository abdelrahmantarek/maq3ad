import type { Locator } from '@playwright/test'
import { localDate } from '../src/lib/time'
import { Customer, expect, freeHours, NEEDS_SERVER, requestId, test } from './live'

test.skip(...NEEDS_SERVER)

type Booking = { id: string; code: string; version: number; startsAt: string; status: string; paid: boolean }

const middle = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded()
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('a booking is taken, moved, paid and cancelled against real rules', async ({ page, panel, t, desk, refusals, isMobile }) => {
  const { pitchId, date, slots } = await freeHours(4)
  const column = page.locator(`[data-column="${pitchId}|${date}"]`)
  const slot = (n: number) => column.locator(`[data-slot="${slots[n].localStart}"]`)
  await page.goto(`/calendar?date=${date}&pitch=${pitchId}`)

  // Someone on the site is faster: refused with the reason, and the form keeps what was typed.
  refusals.add('409 slot_unavailable')
  await slot(0).click()
  await page.getByRole('menuitem', { name: t.calendar.slotMenu.book }).click()
  let dialog = panel.dialog(t.bookings.create.title)
  const field = (label: string) => dialog.getByLabel(label, { exact: true })
  const note = dialog.getByLabel(t.bookings.create.note)
  // Demo mode fills in and locks the details of the customer.
  if (await field(t.bookings.create.name).isEnabled()) {
    await field(t.bookings.create.name).fill('Sample Player')
    await field(t.bookings.create.phone).fill('01000004321')
  }
  await note.fill('By phone')
  await field(t.bookings.create.informed).check()
  await expect(field(t.bookings.create.start)).toHaveValue(String(Date.parse(slots[0].startsAt)))
  await (await Customer.arrive()).takeHour(pitchId, slots[0].startsAt)
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog.getByText(t.errors.slot_unavailable).first()).toBeVisible()
  await expect(note).toHaveValue('By phone')
  await field(t.bookings.create.start).selectOption(String(Date.parse(slots[1].startsAt)))
  await panel.button(t.bookings.create.submit, dialog).click()
  await expect(dialog).toHaveCount(0)

  const details = panel.dialog(t.bookings.panel.title)
  await expect(details).toContainText('By phone')
  const id = new URL(page.url()).searchParams.get('booking')!
  const read = () => desk.get<Booking>(`/pitch-bookings/${id}`)
  const made = await read()
  expect([made.startsAt, made.status, made.paid]).toEqual([slots[1].startsAt, 'confirmed', false])
  await expect(details).toContainText(made.code)
  await expect(details).toContainText('•')
  await panel.button(t.actions.reveal, details).click()
  await expect(details.locator('a[href^="tel:"]')).toBeVisible()

  // Moved: by hand with the mouse, from the form on a phone.
  if (isMobile) {
    await panel.button(t.bookings.actions.move, details).click()
    dialog = panel.dialog(t.bookings.move.title)
    await field(t.bookings.create.start).selectOption(String(Date.parse(slots[2].startsAt)))
  } else {
    await panel.button(t.actions.close, details).click()
    const card = page.locator(`[data-item="${id}"]`)
    const to = await middle(slot(2))
    const from = await middle(card)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, from.y + 10, { steps: 3 })
    await page.mouse.move(to.x, to.y, { steps: 12 })
    await expect(page.locator('[data-ghost]')).toHaveAttribute('data-ghost', 'ok')
    await page.mouse.up()
    dialog = panel.dialog(t.bookings.move.title)
  }
  await panel.button(t.bookings.move.reasons[0], dialog).click()
  await panel.button(t.bookings.move.submit, dialog).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => (await read()).startsAt).toBe(slots[2].startsAt)
  if (!isMobile) await page.locator(`[data-item="${id}"]`).click()
  await expect(details).toContainText(t.bookings.panel.moved)

  // Another desk records the payment while this one is about to.
  refusals.add('409 version_conflict').add('409 already_paid')
  await panel.button(t.bookings.actions.markPaid, details).click()
  await desk.post(`/pitch-bookings/${id}/mark-paid`, { version: (await read()).version })
  await panel.button(t.bookings.paid.submit, panel.dialog(t.bookings.paid.title)).click()
  await expect(panel.dialog(t.bookings.paid.title).getByRole('alert')).toBeVisible()
  await panel.button(t.actions.cancel, panel.dialog(t.bookings.paid.title)).click()
  await expect(panel.button(t.bookings.actions.markPaid, details)).toHaveCount(0)

  await panel.button(t.bookings.actions.cancel, details).click()
  dialog = panel.dialog(t.bookings.cancel.title)
  await panel.button(t.bookings.cancel.reasons[0], dialog).click()
  await panel.button(/./, dialog.locator('footer')).last().click()
  await panel.toast(panel.fill(t.bookings.cancel.done, { code: made.code }))
  await expect(details).toContainText(t.payment.refunded)
  await panel.button(t.actions.close, details).click()
  await expect(slot(2)).toBeVisible()
})

test('time is blocked and freed, but never over a booking', async ({ page, panel, t, desk, refusals }) => {
  const { pitchId, date, slots } = await freeHours(3)
  const slot = (n: number) => page.locator(`[data-column="${pitchId}|${date}"] [data-slot="${slots[n].localStart}"]`)
  await page.goto(`/calendar?date=${date}&pitch=${pitchId}`)
  await slot(0).click()
  await page.getByRole('menuitem', { name: t.calendar.slotMenu.block }).click()
  const dialog = panel.dialog(t.calendar.block.title)
  await dialog.getByLabel(t.calendar.block.to, { exact: true }).selectOption(String(Date.parse(slots[1].endsAt)))
  await panel.button(t.calendar.block.reasons[0], dialog).click()

  refusals.add('409 slot_unavailable')
  const { id, code, version } = await desk.post<Booking>('/pitch-bookings', {
    pitchId, startsAt: slots[1].startsAt, slots: 1, customer: { name: 'Sample Player', phone: '+201000004321' }, paid: false, informedOfPolicies: true, requestId: requestId(),
  })
  await panel.button(t.calendar.block.submit, dialog).click()
  await expect(dialog.getByRole('alert')).toContainText(code)
  await desk.post(`/pitch-bookings/${id}/cancel`, { reason: 'End of the test', version, requestId: requestId() })
  await panel.button(t.calendar.block.submit, dialog).click()
  await panel.toast(t.calendar.block.done)

  const time = `${panel.time(Date.parse(slots[0].startsAt))}`
  await page.getByRole('button', { name: new RegExp(`${t.calendar.states.block}.*${time}`) }).click()
  await page.getByRole('menuitem', { name: t.calendar.block.remove }).click()
  await panel.button(t.calendar.block.remove, panel.dialog()).click()
  await panel.toast(t.calendar.block.removed)
  await expect(slot(0)).toBeVisible()
  await expect(slot(1)).toBeVisible()
})

test('attendance of a booking that completed by itself is recorded once', async ({ page, panel, t, desk }) => {
  type Row = { id: string; status: string; startsAt: string; attendanceOpenUntil: string | null }
  const { items } = await desk.post<{ items: Row[] }>('/pitch-bookings/search', { status: ['completed'], pageSize: 50 })
  let open: Row | undefined
  for (const { id } of items) {
    const booking = await desk.get<Row>(`/pitch-bookings/${id}`)
    if (booking.attendanceOpenUntil) open = booking
    if (open) break
  }
  // The sample data has some of these; each run of this journey uses one up.
  test.skip(!open, 'no booking ended within the last day')
  const { id, startsAt, attendanceOpenUntil } = open!
  await page.goto(`/calendar?date=${localDate(Date.parse(startsAt), 'Africa/Cairo')}&booking=${id}`)
  const details = panel.dialog(t.bookings.panel.title)
  await expect(details).toContainText(panel.fill(t.bookings.panel.attendBy, { time: panel.time(Date.parse(attendanceOpenUntil!), 'dateTime') }))
  await panel.button(t.bookings.actions.noShow, details).click()
  await panel.button(t.bookings.noShowConfirm.submit).click()
  await panel.toast(t.bookings.attended.noShow)
  await expect(details).toContainText(t.bookings.statuses.noShow)
  await expect(panel.button(t.bookings.actions.complete, details)).toHaveCount(0)
  const after = await desk.get<Row>(`/pitch-bookings/${id}`)
  expect([after.status, after.attendanceOpenUntil]).toEqual(['noShow', null])
})
