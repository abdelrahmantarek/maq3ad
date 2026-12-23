import type { APIResponse } from '@playwright/test'
import { currentCode, expect, NEEDS_SERVER, requestId, test } from './live'

test.skip(...NEEDS_SERVER)

// Signs in more often than the server allows in a minute, so it may have to wait for the next one.
test.use({ as: null })

test('a new member of staff sets up the second factor, replaces the password and can come back', async ({ page, panel, t, desk, refusals }) => {
  test.setTimeout(420_000)
  const email = `e2e-${requestId().slice(0, 10)}@maq3ad.test`
  const { staff, temporaryPassword } = await desk.post<{ staff: { id: string }; temporaryPassword: string }>('/staff', { name: 'Sample Person', email, role: 'staff' })
  refusals.add('429 rate_limited')
  const enter = async (password: string) => {
    await page.getByLabel(t.auth.email, { exact: true }).fill(email)
    await page.getByLabel(t.auth.password, { exact: true }).fill(password)
    const answer = page.waitForResponse('**/auth/login')
    await panel.button(t.auth.submit).click()
    if ((await answer).status() !== 429) return
    // Other journeys of this run used up the minute: the page counts down and lets us try again.
    await expect(panel.button(t.auth.submit)).toBeDisabled()
    await expect(panel.button(t.auth.submit)).toBeEnabled({ timeout: 65_000 })
    await enter(password)
  }
  const signOut = async () => {
    await panel.button(new RegExp(t.nav.account)).click()
    await page.getByRole('menuitem', { name: t.prefs.signOut }).click()
    await expect(panel.button(t.auth.submit)).toBeVisible()
  }

  refusals.add('401 invalid_credentials')
  await page.goto('/bookings?status=confirmed')
  await enter('not-the-password-1')
  await expect(page.getByText(t.errors.invalid_credentials)).toBeVisible()
  await enter(temporaryPassword)
  await expect(page.getByRole('heading', { name: t.auth.setup.title })).toBeVisible()
  await expect(page.getByRole('img', { name: t.auth.setup.qrAlt })).toBeVisible()

  // Half signed in is not signed in, whatever the address says.
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await enter(temporaryPassword)
  await expect(page.getByRole('img', { name: t.auth.setup.qrAlt })).toBeVisible()

  refusals.add('401 invalid_code')
  const code = page.getByLabel(t.auth.setup.confirm, { exact: true })
  await code.fill('000000')
  await panel.button(t.auth.setup.submit).click()
  await expect(page.getByText(t.errors.invalid_code)).toBeVisible()
  await code.fill(await currentCode(email))
  await panel.button(t.auth.setup.submit).click()
  await expect(page.getByRole('heading', { name: t.auth.recovery.title })).toBeVisible()
  const recovery = (await page.locator('main li, form li, li').allTextContents()).map((text) => text.trim()).filter(Boolean)
  expect(recovery.length).toBeGreaterThan(4)
  await page.getByLabel(t.auth.recovery.acknowledge).check()
  await panel.button(t.auth.recovery.done).click()

  // Fully signed in, and still nothing opens with a password that somebody else has seen.
  const headers = { 'X-Maq3ad-Client': 'e2e/1' }
  const refusal = async (answer: Promise<APIResponse>) => {
    const response = await answer
    return `${response.status()} ${((await response.json()) as { code: string }).code}`
  }
  const replace = page.getByRole('heading', { name: t.auth.replace.title })
  await expect(replace).toBeVisible()
  expect(await refusal(page.request.get('/api/panel/v1/pitches', { headers }))).toBe('403 password_change_required')
  await page.reload()
  await expect(replace).toBeVisible()
  await expect(page.locator('#main')).toHaveCount(0)
  const password = `e2e-${requestId()}`
  const current = page.getByLabel(t.auth.replace.current, { exact: true })
  const next = page.getByLabel(t.auth.change.next, { exact: true })
  await current.fill('not-the-password-1')
  await next.fill(password)
  await panel.button(t.auth.replace.submit).click()
  await expect(page.getByText(t.auth.change.wrong)).toBeVisible()
  await current.fill(temporaryPassword)
  await panel.button(t.auth.replace.submit).click()
  await expect(page.getByRole('heading', { level: 1, name: t.bookings.title })).toBeVisible()
  await expect(page).toHaveURL(/\/bookings\?status=confirmed$/)

  // Prices and hours are read only for staff, on the screen and on the server.
  await panel.go('/pitches')
  await expect(page.getByText(t.pitches.introReadOnly)).toBeVisible()
  const pitches = page.locator(`#main [aria-label="${t.pitches.title}"]`)
  await expect(pitches).toBeVisible()
  await expect(pitches.getByRole('button')).toHaveCount(0)
  const [pitch] = await desk.get<{ id: string; version: number }[]>('/pitches')
  const change = page.request.patch(`/api/panel/v1/pitches/${pitch.id}`, { headers, data: { active: true, version: pitch.version } })
  expect(await refusal(change)).toBe('403 forbidden')

  // Staff neither see nor open what only admins may.
  for (const section of ['customers', 'audit', 'staff'] as const) {
    await panel.go(`/${section}`)
    await expect(page.getByText(t.forbidden.title)).toBeVisible()
  }

  await signOut()
  await enter(password)
  await panel.button(t.auth.code.useRecovery).click()
  await page.getByLabel(t.auth.code.recoveryLabel, { exact: true }).fill(recovery[0].toLowerCase())
  await panel.button(t.auth.code.submit).click()
  await expect(page.locator('#main')).toBeVisible()
  await signOut()
  await enter(password)
  await page.getByLabel(t.auth.code.label, { exact: true }).fill(await currentCode(email))
  await expect(page.locator('#main')).toBeVisible()

  // Switched off by an admin: the next request ends the session on this screen too.
  refusals.add('401 unauthenticated')
  await desk.call('PATCH', `/staff/${staff.id}`, { active: false })
  await panel.go('/orders')
  await expect(page.getByText(t.auth.signedOut)).toBeVisible()
  await expect(page.locator('#main')).toHaveCount(0)
  await enter(password)
  await expect(page.getByText(t.errors.invalid_credentials)).toBeVisible()
})
