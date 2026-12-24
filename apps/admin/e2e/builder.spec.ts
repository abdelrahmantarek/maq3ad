import type { Page } from '@playwright/test'
import { stadiumTexts } from '../src/i18n/stadiums'
import { expect, test, type Panel } from './support'

const trial = { name: { ar: 'استاد التجربة', en: 'Trial Stadium' }, city: { ar: 'مدينة الواحة', en: 'Oasis City' } }

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true })
const block = (page: Page, panel: Panel, label: string) =>
  page.getByRole('button', { name: new RegExp(`^${panel.lang === 'ar' ? 'بلوك' : 'Block'} ${panel.digits(label)}[،,]`) })

async function nameIt(page: Page, panel: Panel) {
  const { details } = panel.t.stadiums
  await page.getByLabel(details.nameAr, { exact: true }).fill(trial.name.ar)
  await page.getByLabel(details.nameEn, { exact: true }).fill(trial.name.en)
  await page.getByLabel(details.cityAr, { exact: true }).fill(trial.city.ar)
  await page.getByLabel(details.cityEn, { exact: true }).fill(trial.city.en)
}

test('a stadium is built, painted and saved, and a match in it asks for the prices of its categories', async ({ page, panel, t }) => {
  const s = t.stadiums
  const b = s.builder
  await panel.signIn('admin', '/stadiums')
  await page.getByRole('link', { name: s.create, exact: true }).click()
  await expect(heading(page, b.template.title)).toBeVisible()
  await page.getByText(b.templates.opposite[0], { exact: true }).click()
  await panel.button(t.actions.next).click()

  // The capacity follows the numbers, and a number that is not allowed changes nothing.
  await expect(heading(page, b.size.title)).toBeFocused()
  const capacity = page.locator('form [role="status"]').last()
  const before = await capacity.textContent()
  const rows = page.getByLabel(b.size.rows, { exact: true }).first()
  await rows.fill(panel.digits('20'))
  await expect(capacity).not.toHaveText(before ?? '')
  const taller = await capacity.textContent()
  await rows.fill('99')
  await expect(rows).toHaveAttribute('aria-invalid', 'true')
  await expect(capacity).toHaveText(taller ?? '')
  await rows.blur()
  await expect(rows).toHaveValue(panel.digits('20'))

  // Sixty blocks fit the limits of the field but not the length of the stand: it says so and does not go on.
  const blocks = page.getByLabel(b.size.blocks.side, { exact: true }).first()
  const enough = await blocks.inputValue()
  await blocks.fill('60')
  await panel.button(t.actions.next).click()
  await expect(page.getByText(b.problems)).toBeInViewport()
  await expect(heading(page, b.size.title)).toBeVisible()
  // Not even by way of the first step, which leads back here.
  await panel.button(t.actions.previous).click()
  await panel.button(t.actions.next).click()
  await expect(page.getByText(b.problems)).toBeVisible()
  await blocks.fill(enough)
  await expect(page.getByText(b.problems)).toHaveCount(0)
  await panel.button(t.actions.next).click()

  // A category that loses its last block stops the way until it has one or is gone.
  const brush = page.getByRole('group', { name: b.categories.brush })
  const nameOf = (i: number) => stadiumTexts[panel.lang].categoryNames[i]
  await brush.getByText(nameOf(0), { exact: true }).click()
  for (const tier of s.tiers.slice(0, 2)) await panel.button(panel.fill(b.categories.fillTier, { tier })).click()
  await panel.button(t.actions.next).click()
  await expect(page.getByText(b.problems)).toBeVisible()
  await expect(heading(page, b.categories.title)).toBeVisible()
  await panel.button(panel.fill(b.categories.edit, { name: nameOf(2) })).click()
  await panel.button(panel.fill(b.categories.remove, { name: nameOf(2) })).click()
  await brush.getByText(nameOf(1), { exact: true }).click()
  await block(page, panel, '101').click()
  await expect(page.getByText(b.problems)).toHaveCount(0)
  await brush.getByText(s.map.closed, { exact: true }).click()
  await block(page, panel, '102').click()
  await brush.getByText(s.map.away, { exact: true }).click()
  await block(page, panel, '103').click()
  await panel.button(t.actions.next).click()

  // Nothing is sent without the names.
  await panel.button(b.preview.create).click()
  await expect(page.getByLabel(s.details.nameAr, { exact: true })).toBeFocused()
  await nameIt(page, panel)
  await panel.button(b.preview.create).click()
  await panel.toast(b.preview.created)
  await expect(page.getByRole('heading', { level: 1, name: trial.name[panel.lang] })).toBeVisible()
  const { stadiums, audit } = await panel.read()
  expect(stadiums).toHaveLength(2)
  expect(audit.filter((a) => a.action === 'stadium.create')).toHaveLength(1)

  // Two stadiums: neither is chosen for the person, and the prices belong to the chosen one.
  await panel.go('/matches')
  await panel.button(t.matches.create).click()
  const form = panel.dialog(t.matches.form.createTitle)
  const prices = form.locator('input[inputmode="decimal"]')
  await expect(prices).toHaveCount(0)
  await panel.choose(t.matches.form.stadium, { label: trial.name[panel.lang] }, form)
  await expect(prices).toHaveCount(2)
  await prices.first().fill('90')
  await panel.choose(t.matches.form.stadium, { label: stadiums.find((x) => x.name.en !== trial.name.en)!.name[panel.lang] }, form)
  await expect(prices).toHaveCount(4)
  await expect(prices.first()).toHaveValue('')
})

test('the keyboard alone builds a stadium', async ({ page, panel, t }) => {
  const s = t.stadiums
  const b = s.builder
  await panel.signIn('admin', '/stadiums/new')
  await page.getByRole('radio', { name: b.templates.rectangle[0] }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: b.templates.oval[0] })).toBeChecked()
  await panel.button(t.actions.next).focus()
  await page.keyboard.press('Enter')
  await expect(heading(page, b.size.title)).toBeFocused()

  const gap = page.getByRole('spinbutton', { name: b.size.gap })
  const was = Number(await gap.getAttribute('aria-valuenow'))
  await gap.focus()
  await page.keyboard.press('ArrowUp')
  await expect(gap).toHaveAttribute('aria-valuenow', String(was + 1))
  await panel.button(t.actions.next).focus()
  await page.keyboard.press('Enter')
  await expect(heading(page, b.categories.title)).toBeFocused()

  // The closing brush, then the third block of the ring by its arrows: one stop of Tab for the whole ring.
  const brush = page.getByRole('group', { name: b.categories.brush })
  await brush.getByRole('radio').first().focus()
  while (!(await brush.getByRole('radio', { name: s.map.closed }).isChecked())) await page.keyboard.press('ArrowDown')
  await block(page, panel, '101').focus()
  const onward = panel.lang === 'ar' ? 'ArrowLeft' : 'ArrowRight'
  await page.keyboard.press(onward)
  await page.keyboard.press(onward)
  await expect(block(page, panel, '103')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(block(page, panel, '103')).toHaveAccessibleName(new RegExp(s.map.closed))
  await expect(page.getByText(panel.fill(b.categories.painted, { label: panel.digits('103'), use: s.map.closed }))).toBeAttached()

  await panel.button(t.actions.next).focus()
  await page.keyboard.press('Enter')
  await nameIt(page, panel)
  await page.keyboard.press('Enter')
  await panel.toast(b.preview.created)
})

test('a new layout is for new matches, and work that was left is found again', async ({ page, panel, t }) => {
  const s = t.stadiums
  const b = s.builder
  await panel.signIn('admin', '/stadiums')
  const before = await panel.read()
  const [stadium] = before.stadiums
  await panel.go(`/stadiums/${stadium.id}`)
  await page.getByRole('link', { name: s.page.editLayout }).click()
  await expect(heading(page, b.size.title)).toBeVisible()

  // Nothing has changed, so there is nothing to save.
  await panel.go(`/stadiums/${stadium.id}/edit?step=preview`)
  await expect(panel.button(b.preview.save)).toBeDisabled()
  await page.goBack()
  await panel.go(`/stadiums/${stadium.id}/edit?step=categories`)
  const closing = page.getByRole('group', { name: b.categories.brush }).getByText(s.map.closed, { exact: true })
  await closing.click()
  await block(page, panel, '101').click()

  await panel.go('/matches')
  await panel.settled()
  await panel.go(`/stadiums/${stadium.id}/edit?step=categories`)
  await expect(page.getByText(b.restored)).toBeVisible()
  await expect(block(page, panel, '101')).toHaveAccessibleName(new RegExp(s.map.closed))
  await panel.button(b.startOver).click()
  await expect(block(page, panel, '101')).not.toHaveAccessibleName(new RegExp(s.map.closed))
  await closing.click()
  await block(page, panel, '102').click()

  // Somebody saved another layout since the work began.
  await panel.go('/matches')
  await panel.settled()
  await page.evaluate((id) => {
    const key = `mq-panel.stadium-draft:${id}`
    sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(key)!), base: 'another' }))
  }, stadium.id)
  await panel.go(`/stadiums/${stadium.id}/edit?step=categories`)
  await expect(page.getByText(b.changedElsewhere)).toBeVisible()
  await expect(block(page, panel, '102')).toHaveAccessibleName(new RegExp(s.map.closed))

  await panel.button(t.actions.next).click()
  await expect(page.getByText(b.preview.keepNote)).toBeVisible()
  await panel.button(b.preview.save).click()
  await panel.toast(b.preview.saved)
  const after = await panel.read()
  expect(after.stadiums[0].layoutVersion).not.toBe(stadium.layoutVersion)
  expect(after.matches.map((m) => m.layoutVersion)).toEqual(before.matches.map((m) => m.layoutVersion))
  expect(after.audit.filter((a) => a.action === 'stadium.layout')).toHaveLength(1)

  // The draft went with the save.
  await panel.go(`/stadiums/${stadium.id}/edit?step=categories`)
  await expect(heading(page, b.categories.title)).toBeVisible()
  await expect(page.getByText(b.restored)).toHaveCount(0)
})

test('the distance to the pitch moves the stands of a layout that came with the application', async ({ page, panel, t }) => {
  const s = t.stadiums
  await panel.signIn('admin', '/stadiums')
  const [stadium] = (await panel.read()).stadiums
  await panel.go(`/stadiums/${stadium.id}/edit?step=size`)
  const gap = page.getByRole('spinbutton', { name: s.builder.size.gap })
  const capacity = page.locator('form [role="status"]').last()
  const before = await capacity.textContent()
  await gap.fill('20')
  await expect(capacity).not.toHaveText(before ?? '')
  await expect(page.getByText(s.builder.problems)).toHaveCount(0)
})
