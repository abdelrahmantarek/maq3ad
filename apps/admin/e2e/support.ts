import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { dictionaries } from '../src/i18n'
import { stadiumTexts } from '../src/i18n/stadiums'
import type { Lang } from '../src/lib/format'
import { fill, formatAmount, formatCount, formatInstant, localDigits, type PluralForms } from '../src/lib/format'

export type PanelOptions = { lang: Lang; theme: 'dark' | 'light' }

/** Noon in Riyadh on a Saturday: a whole afternoon is still ahead and no test depends on the real day. */
export const NOW = '2026-12-26T09:00:00Z'
export const TODAY = '2026-12-26'
export const TOMORROW = '2026-12-27'

export type Who = 'admin' | 'staff' | 'gate' | 'former'
export const PASSWORD = 'sample-pass-1'

const textsOf = (lang: Lang) => ({ ...dictionaries[lang], stadiums: stadiumTexts[lang] })
type Texts = ReturnType<typeof textsOf>

type Fixtures = {
  t: Texts
  panel: Panel
}

export class Panel {
  readonly page: Page
  readonly t: Texts
  readonly lang: Lang

  constructor(page: Page, t: Texts, lang: Lang) {
    this.page = page
    this.t = t
    this.lang = lang
  }

  async password(who: Who, password = PASSWORD) {
    await this.page.getByLabel(this.t.auth.email, { exact: true }).fill(`${who}@maq3ad.test`)
    await this.page.getByLabel(this.t.auth.password, { exact: true }).fill(password)
    await this.page.getByRole('button', { name: this.t.auth.submit, exact: true }).click()
  }

  async signIn(who: Who = 'admin', path = '/calendar') {
    await this.page.goto(path)
    await this.password(who)
    await this.page.getByRole('button', { name: this.t.auth.code.development }).click()
    await expect(this.page.getByLabel(this.t.auth.code.label, { exact: true })).toHaveValue(/^\d{6}$/)
    await this.page.getByRole('button', { name: this.t.auth.code.submit, exact: true }).click()
    await expect(this.page.locator('#main')).toBeVisible()
  }

  /** Moves inside the panel without a reload, the way a link does. */
  async go(path: string) {
    await this.page.evaluate((to) => {
      history.pushState(null, '', to)
      dispatchEvent(new PopStateEvent('popstate'))
    }, path)
  }

  /** Waits until the section on screen has asked for its data and drawn all of it. */
  async settled() {
    await expect(this.page.locator('#main h1').first()).toBeAttached()
    await this.page.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame)
      for (let quiet = 0; quiet < 4; quiet = window.__mqMock!.callsInFlight() ? 0 : quiet + 1) await frame()
    })
    await expect(this.page.locator('#main [aria-busy="true"]')).toHaveCount(0)
  }

  read() {
    return this.page.evaluate(() => window.__mqMock!.read())
  }

  dialog(title?: string): Locator {
    return title ? this.page.getByRole('dialog', { name: title, exact: true }) : this.page.getByRole('dialog')
  }

  button(name: string | RegExp, within: Locator | Page = this.page): Locator {
    return within.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name })
  }

  /** The button of a select, by the label of its field. The hidden select after it holds the options and the value. */
  list(label: string, within: Locator | Page = this.page): Locator {
    return within.getByRole('combobox', { name: label, exact: true })
  }

  options(label: string, within: Locator | Page = this.page): Locator {
    return this.list(label, within).locator('xpath=following-sibling::select/option')
  }

  /** Chooses by value, place or text the way people do: opens the list or the sheet and presses the row. */
  async choose(label: string, want: string | { index: number } | { label: string }, within: Locator | Page = this.page) {
    const button = this.list(label, within)
    await button.click()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    const rows = this.page.locator(`[id="${await button.getAttribute('aria-controls')}"] [role="option"]`)
    if (typeof want === 'string') await rows.and(this.page.locator(`[data-value="${want}"]`)).click()
    else if ('index' in want) await rows.nth(want.index).click()
    else await rows.getByText(want.label, { exact: true }).click()
    await expect(button).toHaveAttribute('aria-expanded', 'false')
  }

  /** Types a text into its two fields, one for each language. */
  async fillBoth(label: string, text: { ar: string; en: string }, within: Locator | Page = this.page) {
    await within.getByLabel(fill(this.t.pitches.inArabic, { label }), { exact: true }).fill(text.ar)
    await within.getByLabel(fill(this.t.pitches.inEnglish, { label }), { exact: true }).fill(text.en)
  }

  async chosen(label: string, value: string, within: Locator | Page = this.page) {
    await expect(this.list(label, within).locator('xpath=following-sibling::select')).toHaveValue(value)
  }

  toast(text: string | RegExp) {
    return expect(this.page.locator('[role="status"][popover]').getByText(text)).toBeVisible()
  }

  /** An amount as it reads on screen, beside the sign. */
  money = (minor: number) => `${formatAmount(minor, this.lang)} ${this.t.money.currency}`
  time = (instant: number, style: 'time' | 'dateTime' = 'time') => formatInstant(instant, 'Asia/Riyadh', this.lang, style)
  count = (count: number, forms: PluralForms) => formatCount(count, forms, this.lang)
  digits = (text: string) => localDigits(text, this.lang)
  fill = fill
}

export const test = base.extend<Fixtures & PanelOptions>({
  lang: ['ar', { option: true }],
  theme: ['dark', { option: true }],
  t: async ({ lang }, provide) => provide(textsOf(lang)),
  page: async ({ page, lang, theme }, provide) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text())
    })
    await page.clock.install({ time: new Date(NOW) })
    await page.addInitScript(
      ([l, th]) => {
        localStorage.setItem('mq-panel.lang', l)
        localStorage.setItem('mq-panel.theme', th)
      },
      [lang, theme],
    )
    await provide(page)
    expect(problems, 'errors in the console').toEqual([])
  },
  panel: async ({ page, t, lang }, provide) => provide(new Panel(page, t, lang)),
})

export { expect }
