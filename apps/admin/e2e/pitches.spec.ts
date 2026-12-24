import type { Locator } from '@playwright/test'
import { expect, test, type Panel } from './support'

const AREA = { ar: 'حي الهضبة', en: 'Plateau District' }
const CITY = { ar: 'جدة', en: 'Jeddah' }
const FACILITY = { ar: 'ملعب الواحة الكبير', en: 'Grand Oasis Stadium' }
const PITCH = { ar: 'نجوم المرسى', en: 'Marsa Stars' }

async function describePitch(panel: Panel, form: Locator) {
  const t = panel.t.pitches
  await panel.fillBoth(t.form.description, { ar: 'ملعب خماسي\nبإضاءة ليلية', en: 'Five-a-side pitch\nwith floodlights' }, form)
  await panel.choose(t.sport, 'football5', form)
  await panel.choose(t.form.surface, 'turf', form)
  await form.getByLabel(t.form.players, { exact: true }).fill('١٠')
  await form.getByLabel(t.edit.price, { exact: true }).fill('300')
}

test('an area, a facility and a pitch are added from one form, which keeps what was typed', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  await panel.button(t.pitches.create.action).click()
  const form = panel.dialog(t.pitches.create.action)
  await panel.fillBoth(t.pitches.form.name, PITCH, form)

  await panel.button(t.pitches.facility.create, form).click()
  const facility = panel.dialog(t.pitches.facility.create)
  await panel.fillBoth(t.pitches.facility.name, FACILITY, facility)
  await panel.fillBoth(t.pitches.facility.address, AREA, facility)
  await facility.getByLabel(t.pitches.amenities.parking, { exact: true }).check()

  await panel.button(t.pitches.area.create, facility).click()
  const area = panel.dialog(t.pitches.area.create)
  await panel.fillBoth(t.pitches.area.name, AREA, area)
  await panel.fillBoth(t.pitches.area.city, CITY, area)
  // Enter sends the form in front and neither of those behind it.
  await page.keyboard.press('Enter')
  await panel.toast(panel.fill(t.pitches.area.created, { name: AREA[panel.lang] }))
  await expect(area).toHaveCount(0)
  await expect(panel.button(t.pitches.area.create, facility)).toBeFocused()
  await expect(panel.list(t.pitches.area.label, facility)).toContainText(AREA[panel.lang])

  await panel.button(t.pitches.facility.submit, facility).click()
  await expect(facility).toHaveCount(0)
  await expect(panel.list(t.pitches.facility.label, form)).toContainText(FACILITY[panel.lang])
  await expect(form.getByLabel(panel.fill(t.pitches.inEnglish, { label: t.pitches.form.name }), { exact: true })).toHaveValue(PITCH.en)

  await describePitch(panel, form)
  await panel.button(t.pitches.create.submit, form).click()
  await panel.toast(panel.fill(t.pitches.create.done, { name: PITCH[panel.lang] }))
  await expect(form).toHaveCount(0)
  const row = page.getByRole('row').filter({ hasText: PITCH[panel.lang] })
  await expect(row).toContainText(FACILITY[panel.lang])
  await expect(row).toContainText(panel.money(31_500))
  await expect(row).toContainText(t.pitches.active)

  const stored = await panel.read()
  expect(stored.pitches.at(-1)).toMatchObject({
    slug: 'marsa-stars',
    description: { en: 'Five-a-side pitch\nwith floodlights' },
    facility: { slug: 'grand-oasis-stadium', amenities: ['parking'], area: { slug: 'plateau-district', city: CITY } },
    players: 10,
    peakPriceMinor: 30_000,
    slotMinutes: 60,
  })
  expect(stored.audit.slice(-3).map((entry) => entry.action)).toEqual(['area.create', 'facility.create', 'pitch.create'])
  await panel.go('/audit')
  for (const action of ['area.create', 'facility.create', 'pitch.create']) {
    await expect(page.getByRole('row').filter({ hasText: t.audit.actions[action] })).toHaveCount(1)
  }
})

test('everything about a pitch can be changed, and only that is sent', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const pitch = (await panel.read()).pitches[1]
  const open = (name: string) => panel.button(panel.fill(t.pitches.edit.title, { name })).click()
  await open(pitch.name[panel.lang])
  const form = panel.dialog(panel.fill(t.pitches.edit.title, { name: pitch.name[panel.lang] }))
  await expect(form.getByLabel(panel.fill(t.pitches.inArabic, { label: t.pitches.form.description }), { exact: true })).toHaveValue(pitch.description.ar)
  await expect(form.getByText(t.pitches.form.sportNote)).toHaveCount(0)
  await panel.fillBoth(t.pitches.form.name, PITCH, form)
  await panel.choose(t.pitches.sport, 'basketball', form)
  await expect(form.getByText(t.pitches.form.sportNote)).toBeVisible()
  await panel.choose(t.pitches.form.surface, 'wood', form)
  await panel.choose(t.pitches.form.cover, 'indoor', form)
  await form.getByLabel(t.pitches.form.players, { exact: true }).fill('12')
  await panel.choose(t.pitches.form.maxSlots, '2', form)
  await panel.button(t.actions.save, form).click()
  await panel.toast(panel.fill(t.pitches.edit.done, { name: PITCH[panel.lang] }))
  await expect(page.getByRole('row').filter({ hasText: PITCH[panel.lang] })).toContainText(t.sports.basketball)

  const stored = await panel.read()
  expect(stored.pitches[1]).toMatchObject({
    slug: pitch.slug, name: PITCH, description: pitch.description, sport: 'basketball', surface: 'wood', indoor: true, players: 12, maxSlots: 2,
    priceMinor: pitch.priceMinor, version: pitch.version + 1,
  })
  expect(stored.audit.at(-1)).toEqual({ action: 'pitch.update', summary: `${pitch.slug}: Name, Sport, Surface, Indoor, Players, MaxSlots` })

  // Opened again it starts from what was saved, and saving that again sends nothing.
  await open(PITCH[panel.lang])
  await expect(form).toHaveCount(0)
  const again = panel.dialog(panel.fill(t.pitches.edit.title, { name: PITCH[panel.lang] }))
  await panel.chosen(t.pitches.form.cover, 'indoor', again)
  await panel.button(t.actions.save, again).click()
  await expect(again).toHaveCount(0)
  expect((await panel.read()).audit).toHaveLength(stored.audit.length)
})

test('a facility and its area change for every pitch in them', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const { pitches } = await panel.read()
  const pitch = pitches[0]
  const neighbours = pitches.filter((p) => p.facility.id === pitch.facility.id)
  expect(neighbours.length).toBeGreaterThan(1)
  const title = panel.fill(t.pitches.edit.title, { name: pitch.name[panel.lang] })
  await panel.button(title).click()
  const form = panel.dialog(title)
  await form.getByLabel(t.pitches.form.players, { exact: true }).fill('8')
  await panel.button(t.pitches.facility.edit, form).click()
  const facility = panel.dialog(panel.fill(t.pitches.facility.editTitle, { name: pitch.facility.name[panel.lang] }))
  await panel.fillBoth(t.pitches.facility.name, FACILITY, facility)
  await panel.button(t.pitches.area.edit, facility).click()
  const area = panel.dialog(panel.fill(t.pitches.area.editTitle, { name: pitch.facility.area.name[panel.lang] }))
  // It starts from the city it is in, and one language of it is not enough.
  const cityInEnglish = area.getByLabel(panel.fill(t.pitches.inEnglish, { label: t.pitches.area.city }), { exact: true })
  await expect(cityInEnglish).toHaveValue(pitch.facility.area.city.en)
  await panel.fillBoth(t.pitches.area.name, AREA, area)
  await cityInEnglish.fill(' ')
  await panel.button(t.actions.save, area).click()
  await expect(cityInEnglish).toBeFocused()
  await expect(cityInEnglish).toHaveAccessibleDescription(t.form.required)
  await panel.fillBoth(t.pitches.area.city, CITY, area)
  await panel.button(t.actions.save, area).click()
  await expect(area).toHaveCount(0)
  await expect(panel.list(t.pitches.area.label, facility)).toContainText(AREA[panel.lang])
  await panel.button(t.actions.save, facility).click()
  await expect(facility).toHaveCount(0)
  await expect(form).toContainText(FACILITY[panel.lang])
  await expect(form).toContainText(AREA[panel.lang])
  // What was typed before is still there.
  await expect(form.getByLabel(t.pitches.form.players, { exact: true })).toHaveValue('8')
  await panel.button(t.actions.cancel, form).click()
  await expect(page.getByRole('row').filter({ hasText: FACILITY[panel.lang] })).toHaveCount(neighbours.length)
  const after = (await panel.read()).pitches.filter((p) => p.facility.id === pitch.facility.id)
  expect(after.map((p) => p.facility.slug)).toEqual(neighbours.map(() => pitch.facility.slug))
  expect(after.map((p) => p.facility.area.city)).toEqual(neighbours.map(() => CITY))
})

test('a new pitch that is sent with nothing in it goes to its first field', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  await panel.button(t.pitches.create.action).click()
  const form = panel.dialog(t.pitches.create.action)
  // The end of the form, where the button that sends it is pressed from.
  await panel.button(t.pitches.edit.addRule, form).scrollIntoViewIfNeeded()
  await panel.button(t.pitches.create.submit, form).click()
  const facility = panel.list(t.pitches.facility.label, form)
  await expect(facility).toBeFocused()
  await expect(facility).toBeInViewport()
  await expect(facility).toHaveAccessibleDescription(t.form.required)
  await panel.choose(t.pitches.facility.label, { index: 1 }, form)
  await page.keyboard.press('Escape')
  await panel.button(t.form.unsaved.discard).click()
  await expect(form).toHaveCount(0)
})

test('each mistake is said under its field and the focus goes to the first', async ({ panel, t }) => {
  await panel.signIn('admin', '/pitches')
  await panel.button(t.pitches.create.action).click()
  const form = panel.dialog(t.pitches.create.action)
  const send = () => panel.button(t.pitches.create.submit, form).click()
  await panel.choose(t.pitches.facility.label, { index: 1 }, form)
  await panel.fillBoth(t.pitches.form.name, { ar: PITCH.ar, en: ' ' }, form)
  await describePitch(panel, form)
  const players = form.getByLabel(t.pitches.form.players, { exact: true })
  const price = form.getByLabel(t.pitches.edit.price, { exact: true })
  await players.fill('1')
  await price.fill('100001')
  await send()
  const english = form.getByLabel(panel.fill(t.pitches.inEnglish, { label: t.pitches.form.name }), { exact: true })
  await expect(english).toBeFocused()
  await expect(english).toHaveAccessibleDescription(t.form.required)
  await expect(players).toHaveAttribute('aria-invalid', 'true')
  await expect(price).toHaveAccessibleDescription(new RegExp(t.pitches.problems.tooMuch.split('{')[0].trim()))
  await english.fill(PITCH.en)
  await send()
  await expect(players).toBeFocused()
  await players.fill('10')
  await price.fill('300')

  // Closed all week: no field carries it, so its message is brought into sight.
  const days = form.getByRole('switch')
  for (let day = 0; day < 7; day++) await days.nth(day).click()
  await price.scrollIntoViewIfNeeded()
  await send()
  await expect(form.getByText(t.pitches.problems.noDays)).toBeInViewport()
  await expect(panel.dialog(t.pitches.create.action)).toBeVisible()
})

test('a slot is an hour, which the forms say and do not let anyone change', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const [pitch] = (await panel.read()).pitches
  for (const title of [t.pitches.create.action, panel.fill(t.pitches.edit.title, { name: pitch.name[panel.lang] })]) {
    await panel.button(title).click()
    const form = panel.dialog(title)
    const shown = form.locator('div').filter({ has: page.getByText(t.pitches.form.slotMinutes, { exact: true }) }).last()
    await expect(shown).toContainText(panel.lang === 'ar' ? '٦٠ دقيقة' : '60 minutes')
    await expect(shown).toContainText(t.pitches.form.slotFixed)
    await expect(shown.locator('button, input, select')).toHaveCount(0)
    await panel.button(t.actions.cancel, form).click()
    await expect(form).toHaveCount(0)
  }
})

test('a lost answer does not add a pitch twice', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  const before = (await panel.read()).pitches.length
  await panel.button(t.pitches.create.action).click()
  const form = panel.dialog(t.pitches.create.action)
  await panel.choose(t.pitches.facility.label, { index: 1 }, form)
  await panel.fillBoth(t.pitches.form.name, PITCH, form)
  await describePitch(panel, form)
  await page.evaluate(() => window.__mqMock!.failNext('network_error', 0, true))
  await panel.button(t.pitches.create.submit, form).click()
  await expect(form.getByRole('alert')).toContainText(t.errors.network_error)
  await panel.button(t.pitches.create.submit, form).click()
  await expect(form).toHaveCount(0)
  expect((await panel.read()).pitches).toHaveLength(before + 1)
})

test('the keyboard alone adds a facility in a new area', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/pitches')
  await panel.settled()
  const press = (...keys: string[]) => keys.reduce((before, key) => before.then(() => page.keyboard.press(key)), Promise.resolve())
  const type = (text: string) => page.keyboard.insertText(text)
  const opener = panel.button(t.pitches.facility.create)
  await opener.focus()
  await press('Enter')
  const form = panel.dialog(t.pitches.facility.create)
  await expect(form.getByLabel(panel.fill(t.pitches.inArabic, { label: t.pitches.facility.name }), { exact: true })).toBeFocused()
  // The keyboard passes over the list and its buttons until the areas have arrived.
  await expect(panel.button(t.pitches.area.create, form)).toBeEnabled()
  await type(FACILITY.ar)
  await press('Tab')
  await type(FACILITY.en)
  // Past the list of areas, to the button under it.
  await press('Tab', 'Tab')
  await expect(panel.button(t.pitches.area.create, form)).toBeFocused()
  await press('Enter')
  const area = panel.dialog(t.pitches.area.create)
  await expect(area).toBeVisible()
  // Escape closes the form in front and leaves the one behind it.
  await press('Escape')
  await expect(area).toHaveCount(0)
  await expect(panel.button(t.pitches.area.create, form)).toBeFocused()
  await press('Enter')
  await expect(area).toBeVisible()
  await type(AREA.ar)
  await press('Tab')
  await type(AREA.en)
  await press('Tab')
  await type(CITY.ar)
  await press('Tab')
  await type(CITY.en)
  await press('Enter')
  await expect(area).toHaveCount(0)
  await expect(panel.button(t.pitches.area.create, form)).toBeFocused()
  await press('Tab')
  await expect(panel.button(t.pitches.area.edit, form)).toBeFocused()
  await press('Tab')
  await type(AREA.ar)
  await press('Tab')
  await type(AREA.en)
  await press('Tab', 'Space')
  await expect(form.getByLabel(t.pitches.amenities.parking, { exact: true })).toBeChecked()
  await press('Enter')
  await panel.toast(panel.fill(t.pitches.facility.created, { name: FACILITY[panel.lang] }))
  await expect(form).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('staff see the pitches and nothing that changes them', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/pitches')
  await expect(page.getByRole('table', { name: t.pitches.title }).locator('tbody tr').first()).toBeVisible()
  await expect(page.locator('#main').getByRole('button')).toHaveCount(0)
})
