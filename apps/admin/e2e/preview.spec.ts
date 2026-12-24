import { expect, test } from './support'

test('the stadium is shown in 3D on request, with the view from a block', async ({ page, panel, t }) => {
  const { view } = t.stadiums.builder
  const fetched: string[] = []
  page.on('request', (request) => /\/preview[-.]/.test(request.url()) && fetched.push(request.url()))
  await panel.signIn('admin', '/stadiums/new?step=preview')
  await expect(panel.button(view.picture)).toHaveAttribute('aria-pressed', 'false')
  // The code of the picture is large: whoever only saves a layout never downloads it.
  expect(fetched).toEqual([])

  await panel.button(view.picture).click()
  const canvas = page.locator('form canvas').first()
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  expect(fetched).toHaveLength(1)
  await expect(panel.button(view.overview)).toBeDisabled()
  await panel.choose(view.block, { index: 4 })
  await panel.button(view.sit).click()
  await expect(page.getByText(panel.fill(view.seated, { label: panel.digits('105') }))).toBeVisible()
  await panel.button(view.overview).click()
  await expect(panel.button(view.overview)).toBeDisabled()

  // The name has nothing to do with the picture, which stays the same one while it is typed.
  await canvas.evaluate((el) => (el.dataset.same = 'yes'))
  await page.getByLabel(t.stadiums.details.nameEn, { exact: true }).fill('Trial Stadium')
  await expect(canvas).toHaveAttribute('data-same', 'yes')

  await panel.button(view.map).click()
  await expect(page.locator('form canvas')).toHaveCount(0)
  await expect(page.locator('form svg [data-block="101"]')).toBeVisible()
})

test('without WebGL the map stays and the stadium can still be saved', async ({ page, panel, t }) => {
  const { builder, details } = t.stadiums
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
    // three writes its reason to the console, which is expected here.
    console.error = () => {}
  })
  await panel.signIn('admin', '/stadiums/new?step=preview')
  await panel.button(builder.view.picture).click()
  await expect(page.getByText(builder.view.failed)).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('form svg [data-block="101"]')).toBeVisible()
  await page.getByLabel(details.nameAr, { exact: true }).fill('استاد التجربة')
  await page.getByLabel(details.nameEn, { exact: true }).fill('Trial Stadium')
  await page.getByLabel(details.cityAr, { exact: true }).fill('مدينة الواحة')
  await page.getByLabel(details.cityEn, { exact: true }).fill('Oasis City')
  await panel.button(builder.preview.create).click()
  await panel.toast(builder.preview.created)
})
