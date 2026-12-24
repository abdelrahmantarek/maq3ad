import { expect, test } from './support'

const pages = [
  '/calendar', '/calendar?date=2027-01-06', '/calendar?view=week', '/calendar?view=week&date=2026-12-28', '/calendar?view=month', '/calendar?view=month&date=2026-11-10',
  '/bookings', '/pitches', '/matches', '/orders', '/gate', '/overview', '/overview?of=matches', '/stadiums', '/stadiums/new', '/stadiums/new?step=size', '/stadiums/new?step=categories', '/stadiums/new?step=preview', '/customers', '/audit', '/staff',
]

/** How far the page, a button or the content of a clipping box reaches past its edge, in pixels. */
const widest = () => {
  const loose = (el: Element) => !el.closest('.overflow-x-auto, .overflow-auto')
  const past = [...document.querySelectorAll('main button, header button')].filter(loose).map((el) => {
    const box = el.getBoundingClientRect()
    return Math.round(Math.max(box.right - innerWidth, -box.left))
  })
  // A box that hides its overflow keeps the page narrow while it cuts text off, so it is measured on its own.
  const cut = [...document.querySelectorAll('.overflow-hidden:not([aria-hidden])')].map((el) => el.scrollWidth - el.clientWidth - 1)
  return Math.max(0, document.documentElement.scrollWidth - innerWidth, ...past, ...cut)
}

for (const lang of ['ar', 'en'] as const) {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    test.describe(`${width} ${lang}`, () => {
      test.use({ lang, viewport: { width, height: width < 768 ? 720 : 900 } })
      test('nothing is wider than the screen, also with larger text', async ({ page, panel }) => {
        await panel.signIn('admin')
        const wide: string[] = []
        const [{ id }] = (await panel.read()).stadiums
        for (const scale of ['100%', '130%']) {
          await page.evaluate((size) => (document.documentElement.style.fontSize = size), scale)
          for (const path of [...pages, `/stadiums/${id}`, `/stadiums/${id}/edit?step=categories`]) {
            await panel.go(path)
            await panel.settled()
            const over = await page.evaluate(widest)
            if (over > 0) wide.push(`${path} at ${scale}: ${over}px`)
          }
        }
        expect(wide).toEqual([])
      })

      test('the screens before the panel fit as well', async ({ page, panel }) => {
        const wide: string[] = []
        const measure = async (step: string) => {
          for (const scale of ['100%', '130%']) {
            await page.evaluate((size) => (document.documentElement.style.fontSize = size), scale)
            const over = await page.evaluate(widest)
            if (over > 0) wide.push(`${step} at ${scale}: ${over}px`)
          }
        }
        await page.goto('/')
        await expect(page.locator('main form')).toBeVisible()
        await measure('password')
        await panel.password('gate')
        await expect(page.locator('main img')).toBeVisible()
        await measure('second factor')
        expect(wide).toEqual([])
      })
    })
  }
}
