import { HOUR } from '../src/lib/time'
import { expect, NOW, test } from './support'

test('the details of a booking never cover its column', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  const last = page.locator('[data-column]').last()
  const pitchId = (await last.getAttribute('data-column'))!.split('|')[0]
  const { bookings } = await panel.read()
  const booking = bookings.find((b) => b.pitchId === pitchId && b.status === 'confirmed' && Math.abs(b.start - Date.parse(NOW)) < 8 * HOUR)!
  const card = page.locator(`[data-item="${booking.id}"]`)
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await panel.go('/calendar')
    await expect(panel.dialog()).toHaveCount(0)
    await card.click()
    const details = panel.dialog(t.bookings.panel.title)
    await expect(details).toBeVisible()
    await expect(details).toHaveCSS('animation-play-state', 'running')
    await details.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    const [of, over, board] = await Promise.all([last, details, page.locator('section:has([data-column])')].map(async (x) => (await x.boundingBox())!))
    const beside = panel.lang === 'ar' ? of.x >= over.x + over.width - 1 : of.x + of.width <= over.x + 1
    expect(beside, `at ${width}`).toBe(true)
    expect(of.x, `at ${width}`).toBeGreaterThanOrEqual(board.x - 1)
    expect(of.x + of.width, `at ${width}`).toBeLessThanOrEqual(board.x + board.width + 1)
    await page.keyboard.press('Escape')
  }
})

test('a chosen booking comes out from under the names of the pitches', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  const { bookings } = await panel.read()
  const now = Date.parse(NOW)
  const early = bookings.filter((b) => b.status === 'completed' && b.end > now - 2 * HOUR && b.end <= now)
  expect(early.length).toBeGreaterThan(1)
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 })
    for (const booking of early) {
      await panel.go('/pitches')
      await panel.go('/calendar')
      const card = page.locator(`[data-item="${booking.id}"]`)
      // Pressed from the script: a press of the mouse would scroll to the card first.
      await card.evaluate((el: HTMLElement) => el.click())
      await expect(panel.dialog(t.bookings.panel.title)).toBeVisible()
      const names = page.locator('section:has([data-column]) [data-head]').first()
      const [of, over] = await Promise.all([card, names].map(async (x) => (await x.boundingBox())!))
      expect(of.y, `at ${width}`).toBeGreaterThanOrEqual(over.y + over.height)
    }
  }
})

test('the calendar shows the whole name of a facility', async ({ page, panel }) => {
  await panel.signIn('staff')
  const { pitches } = await panel.read()
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await panel.settled()
    const names = new Set(pitches.map((p) => p.facility.name[panel.lang]))
    const cut = await page.locator('section:has([data-column]) p').evaluateAll((all) =>
      all.filter((p) => p.checkVisibility() && p.clientWidth > 1 && (p.scrollWidth > p.clientWidth || p.scrollHeight > p.clientHeight + 1)).map((p) => p.textContent),
    )
    expect(cut, `at ${width}`).toEqual([])
    const shown = await page.locator('section:has([data-column]) p').allTextContents()
    expect(shown.some((text) => names.has(text))).toBe(true)
  }
})

test('a cancelled booking and a cancelled order look alike', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/bookings?status=cancelled')
  const look = async (text: string) => {
    const badge = page.getByRole('table').getByText(text, { exact: true }).first()
    await expect(badge).toBeVisible()
    return badge.evaluate((el) => {
      const { color, backgroundColor } = getComputedStyle(el)
      return { color, backgroundColor }
    })
  }
  const booking = await look(t.bookings.statuses.cancelled)
  await panel.go('/orders?status=cancelled')
  expect(await look(t.orders.statuses.cancelled)).toEqual(booking)
})

test('no card of the overview is mostly empty', async ({ page, panel }) => {
  await panel.signIn('admin', '/overview')
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 })
    await panel.settled()
    const empty = await page.locator('#main section').evaluateAll((cards) =>
      cards.map((card) => {
        const end = Math.max(...[...card.children].map((child) => child.getBoundingClientRect().bottom))
        return Math.round(card.getBoundingClientRect().bottom - end)
      }),
    )
    expect(empty.length).toBeGreaterThan(3)
    for (const space of empty) expect(space, `at ${width}`).toBeLessThan(40)
  }
})

test('a peak time from midnight to midnight is written as all day', async ({ panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const pitch = (await panel.read()).pitches.find((p) => p.active && p.peakRules.length > 0)!
  await panel.button(panel.fill(t.pitches.edit.title, { name: pitch.name[panel.lang] })).click()
  const rule = panel.dialog().getByRole('listitem').filter({ has: panel.button(t.pitches.edit.removeRule) }).first()
  await panel.choose(t.calendar.block.from, '0', rule)
  await panel.choose(t.calendar.block.to, '1440', rule)
  await expect(panel.list(t.calendar.block.to, rule)).toHaveText(t.pitches.allDay)
})
