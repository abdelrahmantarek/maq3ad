import { expect, test } from './support'

const adminOnly = ['stadiums', 'customers', 'audit', 'staff'] as const

test('staff neither see nor open the sections of admins', async ({ page, panel, t }) => {
  await panel.signIn('staff')
  const nav = page.getByRole('navigation', { name: t.nav.main })
  await expect(nav.getByRole('link', { name: t.nav.bookings, exact: true })).toBeVisible()
  await expect(panel.button(t.nav.manage)).toHaveCount(0)
  for (const section of adminOnly) {
    await panel.go(`/${section}`)
    await expect(page.getByText(t.forbidden.title)).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
  }
  await panel.go('/matches')
  await expect(page.getByRole('heading', { level: 1, name: t.matches.title })).toBeVisible()
  await expect(panel.button(t.matches.create)).toHaveCount(0)
  const { matches } = await panel.read()
  await panel.go(`/matches/${matches[0].id}`)
  await expect(page.getByText(t.matches.sales.byCategory)).toBeVisible()
  await expect(panel.button(t.matches.actions.cancel)).toHaveCount(0)
  await expect(panel.button(t.matches.actions.edit)).toHaveCount(0)
  await panel.go('/pitches')
  await expect(page.getByText(t.pitches.introReadOnly)).toBeVisible()
  await expect(page.getByRole('table', { name: t.pitches.title }).locator('tbody tr').first()).toBeVisible()
  await expect(page.locator('#main table').getByRole('button')).toHaveCount(0)
})

test('admins reach every section from the menu', async ({ page, panel, t }) => {
  await panel.signIn('admin')
  for (const section of adminOnly) {
    await panel.button(t.nav.manage).click()
    await page.getByRole('menuitem', { name: t.nav[section], exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: t[section].title })).toBeVisible()
  }
  await panel.go('/pitches')
  await expect(page.locator('#main table').getByRole('button').first()).toBeVisible()
  await panel.go('/nowhere')
  await expect(page.getByText(t.notFound.title)).toBeVisible()
})
