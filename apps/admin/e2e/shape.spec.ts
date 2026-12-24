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
