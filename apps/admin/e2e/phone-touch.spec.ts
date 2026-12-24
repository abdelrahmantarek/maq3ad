import { expect, NOW, test } from './support'

/** What a finger can press on screen but is smaller than 44px, by the area that answers and not by what is drawn. */
async function small(root: string): Promise<string[]> {
  const SIZE = 44
  const found = new Set<string>()
  const scope = [...document.querySelectorAll(root)].at(-1) ?? document
  const targets = scope.querySelectorAll<HTMLElement>(
    'a[href], button, summary, input:not([type=file]), textarea, select, [role=button], [role=switch], [role=menuitem], [role=option], [role=slider]',
  )
  for (const target of targets) {
    if (!target.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || target.closest('[aria-hidden=true], [inert]')) continue
    if (target.matches(':disabled') || getComputedStyle(target).pointerEvents === 'none') continue
    // Text for screen readers is one pixel large until the keyboard reaches it.
    if (target.offsetWidth <= 1 || target.offsetHeight <= 1) continue
    target.scrollIntoView({ block: 'center', inline: 'center' })
    const box = target.getBoundingClientRect()
    if (box.width >= SIZE - 0.5 && box.height >= SIZE - 0.5) continue
    const label = target.closest('label') ?? (target instanceof HTMLInputElement ? target.labels?.[0] : null)
    const answers = (x: number, y: number) => {
      const hit = document.elementFromPoint(x, y)
      return !!hit && (target.contains(hit) || !!label?.contains(hit))
    }
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2]
    /** How far the target answers from its middle in one direction. */
    const reach = (dx: number, dy: number) => {
      let far = 0
      while (far < SIZE && answers(x + dx * (far + 1), y + dy * (far + 1))) far++
      return far
    }
    const [width, height] = [reach(1, 0) + reach(-1, 0) + 1, reach(0, 1) + reach(0, -1) + 1]
    if (width >= SIZE - 1 && height >= SIZE - 1) continue
    const name = target.getAttribute('aria-label') ?? target.textContent?.trim().slice(0, 40)
    found.add(`${target.tagName.toLowerCase()} "${name}" ${width}×${height}`)
  }
  return [...found]
}

const pages = [
  '/calendar', '/calendar?view=week', '/calendar?view=month', '/bookings', '/bookings?status=cancelled', '/pitches', '/matches',
  '/overview', '/overview?of=matches', '/stadiums', '/stadiums/new', '/stadiums/new?step=size', '/stadiums/new?step=categories', '/customers', '/audit', '/staff',
]

for (const width of [320, 390, 768, 1000]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: 844 } })

    test('everything to press is large enough for a finger', async ({ page, panel, t }) => {
      const wrong: Record<string, string[]> = {}
      const measure = async (where: string, root = 'body') => {
        if (where !== 'sign in') await panel.settled()
        const list = await page.evaluate(small, root)
        if (list.length > 0) wrong[where] = list
      }
      await page.goto('/')
      await expect(page.locator('main form')).toBeVisible()
      await measure('sign in')
      await panel.signIn('admin')
      for (const path of pages) {
        await panel.go(path)
        await measure(path)
      }
      const { bookings, matches, pitches } = await panel.read()
      const later = (b: { start: number }) => b.start > Date.parse(NOW) + 3_600_000
      const booking = bookings.find((b) => b.status === 'confirmed' && b.contact === 'account' && later(b))!
      const match = matches.find((m) => !m.cancelled && m.kickoff > Date.parse(NOW))!
      await panel.go(`/matches/${match.id}`)
      await measure('match')
      await page.getByRole('button', { name: t.nav.account }).click()
      await measure('menu', '[role=menu]')
      await page.keyboard.press('Escape')
      await panel.go('/customers')
      await page.locator('#main :is(tr, li)').filter({ hasText: '@', visible: true }).first().getByRole('button').click()
      await panel.button(t.customers.reveal).click()
      await expect(page.locator('a[href^="mailto:"]')).toBeVisible()
      await measure('customer')

      await panel.go(`/bookings?open=${booking.id}`)
      const details = panel.dialog(t.bookings.panel.title)
      await panel.button(t.actions.reveal, details).click()
      await expect(details.locator('a[href^="tel:"]')).toBeVisible()
      await measure('booking', 'dialog[open]')
      await panel.button(t.bookings.actions.move, details).click()
      await measure('move', 'dialog[open]')
      await panel.go('/pitches')
      await panel.go(`/bookings?open=${booking.id}`)
      await panel.button(t.bookings.actions.cancel, details).click()
      await measure('cancel', 'dialog[open]')
      await panel.go('/bookings')
      await panel.button(t.bookings.create.title).click()
      await measure('new booking', 'dialog[open]')
      await panel.go('/pitches')
      const name = pitches.find((p) => p.active && p.peakRules.length > 0)!.name[panel.lang]
      await panel.button(panel.fill(t.pitches.edit.title, { name })).click()
      await measure('pitch', 'dialog[open]')
      expect(wrong).toEqual({})
    })
  })
}
