import { expect, test } from './support'

const pages = ['/calendar', '/calendar?view=week', '/calendar?view=month', '/bookings', '/pitches', '/matches', '/orders', '/gate', '/overview', '/overview?of=matches', '/customers', '/audit', '/staff']

for (const lang of ['ar', 'en'] as const) {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    test.describe(`${width} ${lang}`, () => {
      test.use({ lang, viewport: { width, height: width < 768 ? 720 : 900 } })
      test('nothing is wider than the screen, also with larger text', async ({ page, panel }) => {
        await panel.signIn('admin')
        const wide: string[] = []
        for (const scale of ['100%', '130%']) {
          await page.evaluate((size) => (document.documentElement.style.fontSize = size), scale)
          for (const path of pages) {
            await panel.go(path)
            await expect(page.locator('#main h1').first()).toBeAttached()
            await expect(page.locator('#main .skeleton, #main [aria-busy="true"]')).toHaveCount(0)
            const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
            if (over > 0) wide.push(`${path} at ${scale}: ${over}px`)
          }
        }
        expect(wide).toEqual([])
      })
    })
  }
}
