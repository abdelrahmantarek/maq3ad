import { expect, test } from './support'

test('a stadium that is switched off takes no new matches until it is on again', async ({ page, panel, t }) => {
  const s = t.stadiums
  await panel.signIn('admin', '/stadiums')
  const { stadiums } = await panel.read()
  const name = stadiums[0].name[panel.lang]
  await panel.button(panel.fill(s.open, { name })).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByText(s.page.current, { exact: true })).toBeVisible()

  await panel.button(s.page.stop).click()
  await panel.button(s.page.stopSubmit, panel.dialog(panel.fill(s.page.stopTitle, { name }))).click()
  await panel.toast(s.page.stopped)
  await expect(page.getByText(s.inactive, { exact: true })).toBeVisible()

  await panel.go('/matches')
  await panel.button(t.matches.create).click()
  const form = panel.dialog(t.matches.form.createTitle)
  await expect(form.getByText(t.matches.form.noStadium)).toBeVisible()
  await expect(form.locator('input[inputmode="decimal"]')).toHaveCount(0)
  await panel.button(t.actions.cancel, form).click()

  await panel.go(`/stadiums/${stadiums[0].id}`)
  await panel.button(s.page.start).click()
  await panel.toast(s.page.started)
  const { audit } = await panel.read()
  expect(audit.filter((a) => a.action === 'stadium.update')).toHaveLength(2)
})

test('the name and the city of a stadium are kept in both languages', async ({ page, panel, t }) => {
  const s = t.stadiums
  await panel.signIn('admin', '/stadiums')
  const [stadium] = (await panel.read()).stadiums
  await panel.go(`/stadiums/${stadium.id}`)
  await panel.button(s.page.editDetails).click()
  const form = panel.dialog(s.details.title)
  const field = (label: string) => form.getByLabel(label, { exact: true })
  await field(s.details.cityEn).fill('  ')
  await panel.button(t.actions.save, form).click()
  await expect(form.getByText(t.form.required)).toHaveCount(1)
  await expect(field(s.details.cityEn)).toBeFocused()
  await field(s.details.cityEn).fill('North Oasis City')
  await field(s.details.cityAr).fill('مدينة الواحة الشمالية')
  await panel.button(t.actions.save, form).click()
  await panel.toast(s.details.saved)
  await expect(page.getByText(panel.lang === 'ar' ? 'مدينة الواحة الشمالية' : 'North Oasis City')).toBeVisible()
  expect((await panel.read()).stadiums[0].name).toEqual(stadium.name)
})
