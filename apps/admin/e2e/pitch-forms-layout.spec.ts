import type { Locator } from '@playwright/test'
import { expect, test } from './support'

/** How far the front dialog, or anything to press or type into in it, reaches past the edge, in pixels. */
const widest = () => {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1)!
  const past = [...dialog.querySelectorAll('button, input, textarea, label, legend, p')].map((el) => {
    const box = el.getBoundingClientRect()
    return Math.round(Math.max(box.right - innerWidth, -box.left))
  })
  const cut = [dialog, ...dialog.querySelectorAll('.overflow-y-auto, .overflow-hidden')].map((el) => el.scrollWidth - el.clientWidth - 1)
  return Math.max(0, ...past, ...cut)
}

/** The value of the option with the longest text. */
const longest = (list: Locator) =>
  list.locator('xpath=following-sibling::select').evaluate((select: HTMLSelectElement) => {
    const [first] = [...select.options].sort((a, b) => b.text.length - a.text.length)
    return first.value
  })

for (const lang of ['ar', 'en'] as const) {
  for (const width of [320, 390, 768, 1024, 1440]) {
    test.describe(`${width} ${lang}`, () => {
      test.use({ lang, viewport: { width, height: width < 768 ? 720 : 900 } })
      test('the forms of pitches, facilities and areas fit, also with larger text', async ({ page, panel, t }) => {
        await panel.signIn('admin', '/pitches')
        const wide: string[] = []
        const measure = async (step: string) => {
          for (const scale of ['100%', '130%']) {
            await page.evaluate((size) => (document.documentElement.style.fontSize = size), scale)
            const over = await page.evaluate(widest)
            if (over > 0) wide.push(`${step} at ${scale}: ${over}px`)
          }
          await page.evaluate(() => (document.documentElement.style.fontSize = ''))
        }
        await panel.button(t.pitches.create.action).click()
        const form = panel.dialog(t.pitches.create.action)
        await panel.choose(t.pitches.form.slotMinutes, '90', form)
        await panel.button(t.pitches.edit.addRule, form).click()
        await measure('new pitch')
        await panel.button(t.pitches.create.submit, form).click()
        await expect(panel.list(t.pitches.facility.label, form)).toBeFocused()
        await measure('new pitch with mistakes')
        // The longest name of the list decides how wide the field wants to be.
        await panel.choose(t.pitches.facility.label, await longest(panel.list(t.pitches.facility.label, form)), form)
        await measure('new pitch in a chosen facility')
        await panel.button(t.pitches.facility.create, form).click()
        const facility = panel.dialog(t.pitches.facility.create)
        await panel.button(t.pitches.facility.submit, facility).click()
        await measure('new facility with mistakes')
        await panel.choose(t.pitches.area.label, await longest(panel.list(t.pitches.area.label, facility)), facility)
        await measure('new facility in a chosen area')
        await panel.button(t.pitches.area.create, facility).click()
        const area = panel.dialog(t.pitches.area.create)
        await panel.button(t.pitches.area.submit, area).click()
        await measure('new area with mistakes')
        expect(wide).toEqual([])
      })
    })
  }
}
