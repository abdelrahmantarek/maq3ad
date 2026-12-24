import { expect, PASSWORD, test } from './support'

test('nothing of the panel shows before the second factor is done', async ({ page, panel, t }) => {
  await page.goto('/bookings')
  await expect(page.getByRole('heading', { name: t.auth.title })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await panel.password('admin')
  await expect(page.getByLabel(t.auth.code.label, { exact: true })).toBeFocused()
  // Half signed in: a reload does not open the panel either.
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: t.auth.submit, exact: true })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
})

test('signing in returns to the page that was asked for', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/bookings?status=confirmed')
  await expect(page).toHaveURL(/\/bookings\?status=confirmed$/)
  await expect(page.getByRole('heading', { level: 1, name: t.bookings.title })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: t.bookings.title })).toBeVisible()
})

test('a wrong password and a deactivated account get the same answer', async ({ page, panel, t }) => {
  await page.goto('/calendar')
  await panel.password('admin', 'wrong-pass-1')
  await expect(page.getByText(t.errors.invalid_credentials)).toBeVisible()
  await panel.password('former')
  await expect(page.getByText(t.errors.invalid_credentials)).toBeVisible()
  await expect(page.getByLabel(t.auth.code.label, { exact: true })).toHaveCount(0)
})

test('a wrong code keeps the panel closed, and too many of them lock it for a while', async ({ page, panel, t }) => {
  await page.goto('/calendar')
  await panel.password('admin')
  const code = page.getByLabel(t.auth.code.label, { exact: true })
  await code.fill('000000')
  await panel.button(t.auth.code.submit).click()
  await expect(page.getByText(t.errors.invalid_code)).toBeVisible()
  for (let i = 0; i < 5; i++) {
    if (await page.getByText(t.errors.rate_limited).isVisible()) break
    await code.fill('000000')
    await panel.button(t.auth.code.submit).click()
    await expect(panel.button(t.auth.code.submit)).not.toHaveAttribute('aria-busy', 'true')
  }
  await expect(page.getByText(t.errors.rate_limited)).toBeVisible()
  await expect(page.locator('#main')).toHaveCount(0)
})

test('a recovery code works once', async ({ page, panel, t }) => {
  const useRecovery = async () => {
    await panel.password('admin')
    await panel.button(t.auth.code.useRecovery).click()
    await page.getByLabel(t.auth.code.recoveryLabel, { exact: true }).fill('7kq2m-9xwdr')
    await panel.button(t.auth.code.submit).click()
  }
  await page.goto('/calendar')
  await useRecovery()
  await expect(page.locator('#main')).toBeVisible()
  await panel.button(new RegExp(t.nav.account)).click()
  await page.getByRole('menuitem', { name: t.prefs.signOut }).click()
  await useRecovery()
  await expect(page.getByText(t.errors.invalid_code)).toBeVisible()
  await expect(page.locator('#main')).toHaveCount(0)
})

test('the first sign-in sets up the second factor, hands out recovery codes and replaces the temporary password', async ({ page, panel, t }) => {
  await page.goto('/gate')
  await panel.password('gate')
  await expect(page.getByRole('heading', { name: t.auth.setup.title })).toBeVisible()
  await expect(page.getByRole('img', { name: t.auth.setup.qrAlt })).toBeVisible()
  await panel.button(t.auth.code.development).click()
  await expect(page.getByLabel(t.auth.setup.confirm, { exact: true })).toHaveValue(/^\d{6}$/)
  await panel.button(t.auth.setup.submit).click()
  await expect(page.getByRole('heading', { name: t.auth.recovery.title })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(panel.button(t.auth.recovery.done)).toBeDisabled()
  await page.getByLabel(t.auth.recovery.acknowledge).check()
  await panel.button(t.auth.recovery.done).click()

  const { replace, change } = t.auth
  const next = page.getByLabel(change.next, { exact: true })
  await expect(page.getByRole('heading', { name: replace.title })).toBeVisible()
  await expect(page.getByLabel(replace.current, { exact: true })).toBeFocused()
  await expect(page.locator('#main')).toHaveCount(0)
  // A reload finds the same step, not the panel.
  await page.reload()
  await expect(page.getByRole('heading', { name: replace.title })).toBeVisible()
  await expect(page.locator('#main')).toHaveCount(0)
  await page.getByLabel(replace.current, { exact: true }).fill(PASSWORD)
  await next.fill(PASSWORD)
  await panel.button(replace.submit).click()
  await expect(page.getByText(t.errors.same_password)).toBeVisible()
  await next.fill('another-pass-2')
  await panel.button(replace.submit).click()
  await expect(page.getByRole('heading', { level: 1, name: t.gate.title })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: t.gate.title })).toBeVisible()
})

test('a password that turns temporary while the panel is open closes it until it is replaced', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/calendar')
  await page.evaluate(() => window.__mqMock!.handPassword('staff@maq3ad.test'))
  await panel.go('/bookings')
  await expect(page.getByRole('heading', { name: t.auth.replace.title })).toBeVisible()
  await expect(page.locator('#main')).toHaveCount(0)
  await page.getByLabel(t.auth.replace.current, { exact: true }).fill(PASSWORD)
  await page.getByLabel(t.auth.change.next, { exact: true }).fill('another-pass-2')
  await panel.button(t.auth.replace.submit).click()
  await expect(page.getByRole('heading', { level: 1, name: t.bookings.title })).toBeVisible()
})

test('signing out closes the panel, also with the back button', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/pitches')
  await panel.button(new RegExp(t.nav.account)).click()
  await page.getByRole('menuitem', { name: t.prefs.signOut }).click()
  await expect(page.getByRole('button', { name: t.auth.submit, exact: true })).toBeVisible()
  await page.goBack().catch(() => null)
  await expect(page.locator('#main')).toHaveCount(0)
})

test('the password can be changed from the account menu', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  await panel.button(new RegExp(t.nav.account)).click()
  await page.getByRole('menuitem', { name: t.auth.change.action }).click()
  const dialog = panel.dialog(t.auth.change.title)
  await dialog.getByLabel(t.auth.change.current, { exact: true }).fill('wrong-pass-1')
  await dialog.getByLabel(t.auth.change.next, { exact: true }).fill('short')
  await panel.button(t.auth.change.submit, dialog).click()
  await expect(dialog.getByText(t.errors.weak_password)).toBeVisible()
  await dialog.getByLabel(t.auth.change.next, { exact: true }).fill('another-pass-2')
  await panel.button(t.auth.change.submit, dialog).click()
  await expect(dialog.getByText(t.auth.change.wrong)).toBeVisible()
  await dialog.getByLabel(t.auth.change.current, { exact: true }).fill('sample-pass-1')
  await panel.button(t.auth.change.submit, dialog).click()
  await panel.toast(t.auth.change.done)
  await expect(dialog).toHaveCount(0)
})

test('the tab is named in the language of the panel, before and after signing in', async ({ page, panel, t }) => {
  await page.goto('/bookings')
  await expect(page).toHaveTitle(`${t.auth.title} | ${t.app.name}`)
  await panel.signIn('staff', '/bookings')
  await expect(page).toHaveTitle(`${t.bookings.title} | ${t.app.name}`)
  await panel.go('/audit')
  await expect(page).toHaveTitle(`${t.forbidden.title} | ${t.app.name}`)
})

test('a typed password can be shown and hidden again', async ({ page, panel, t }) => {
  await page.goto('/')
  const field = page.getByLabel(t.auth.password, { exact: true })
  await field.fill(PASSWORD)
  await expect(field).toHaveAttribute('type', 'password')
  await panel.button(t.actions.showPassword).click()
  await expect(field).toHaveAttribute('type', 'text')
  await expect(field).toHaveValue(PASSWORD)
  await panel.button(t.actions.hidePassword).click()
  await expect(field).toHaveAttribute('type', 'password')
})
