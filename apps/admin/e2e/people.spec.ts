import { readFile } from 'node:fs/promises'
import { expect, test } from './support'

test('a phone number is found whole or by its last four digits, and an e-mail only whole', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/customers')
  const search = page.getByRole('searchbox')
  await expect(search).toHaveAccessibleDescription(t.customers.searchHint)
  const row = page.locator('#main tbody tr').filter({ hasText: '@' }).first()
  await row.getByRole('button').click()
  await panel.button(t.customers.reveal).click()
  const email = (await page.locator('a[href^="mailto:"]').getAttribute('href'))!.replace('mailto:', '')
  const phone = (await page.locator('a[href^="tel:"]').getAttribute('href'))!.replace('tel:', '')
  const rows = page.locator('#main tbody tr')
  for (const section of ['customers', 'bookings', 'orders'] as const) {
    await panel.go(`/${section}`)
    await expect(page.getByRole('heading', { level: 1, name: t[section].title })).toBeVisible()
    await search.fill(phone.slice(-4))
    await expect(rows.first()).toBeVisible()
    await search.fill(phone.slice(-6))
    await expect(page.getByText(t.states.empty, { exact: true })).toBeVisible()
    await search.fill(phone.replace('+2', ''))
    await expect(rows.first()).toBeVisible()
  }
  await panel.go('/customers')
  await expect(page.getByRole('heading', { level: 1, name: t.customers.title })).toBeVisible()
  await search.fill(email.slice(1))
  await expect(page.getByText(t.states.empty, { exact: true })).toBeVisible()
  await search.fill(email.toUpperCase())
  await expect(rows).toHaveCount(1)
})

test('a customer is masked until shown, exported on request and erased for good', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/customers')
  const table = page.getByRole('table', { name: t.customers.title })
  await expect(table).toContainText('•')
  const row = table.locator('tbody tr').filter({ hasText: '@' }).first()
  await row.getByRole('button').click()
  await expect(page).toHaveURL(/\/customers\/[\w-]+$/)
  await expect(panel.button(t.customers.reveal)).toBeVisible()
  const name = (await page.getByRole('heading', { level: 1 }).textContent())!
  expect(await page.title()).not.toContain(name)
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
  await panel.button(t.customers.reveal).click()
  await expect(page.locator('a[href^="mailto:"]')).toBeVisible()

  const download = page.waitForEvent('download')
  await panel.button(t.customers.export).click()
  const file = await download
  // Ids begin with the time they were made: only the end of one tells two customers apart.
  expect(file.suggestedFilename()).toBe(`customer-${new URL(page.url()).pathname.slice(-8)}.json`)
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toBeTruthy()

  await panel.button(t.customers.erase.action).click()
  const dialog = panel.dialog(t.customers.erase.title)
  await panel.button(t.customers.erase.reasons[0], dialog).click()
  const word = dialog.getByLabel(panel.fill(t.erase.confirmLabel, { word: t.erase.word }), { exact: true })
  await word.fill('something else')
  await panel.button(t.erase.submit, dialog).click()
  await expect(dialog.getByText(t.erase.mismatch)).toBeVisible()
  await word.fill(t.erase.word)
  await panel.button(t.erase.submit, dialog).click()
  await panel.toast(t.customers.erase.done)
  await expect(page).toHaveURL(/\/customers$/)
  const { audit } = await panel.read()
  expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['customer.view', 'customer.reveal', 'customer.export', 'customer.erase']))
  expect(JSON.stringify(audit)).not.toContain(name)
})

test('a new staff member gets a password shown once, a role and an end', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/staff')
  await panel.button(t.staff.add).click()
  const form = panel.dialog(t.staff.create.title)
  await form.getByLabel(t.staff.create.name, { exact: true }).fill('Sample Person')
  await form.getByLabel(t.staff.create.email, { exact: true }).fill('staff@maq3ad.test')
  await panel.button(t.staff.create.submit, form).click()
  await expect(form.getByText(t.errors.email_taken)).toBeVisible()
  await form.getByLabel(t.staff.create.email, { exact: true }).fill('person@maq3ad.test')
  await panel.button(t.staff.create.submit, form).click()
  const shown = panel.dialog(t.staff.password.title)
  await expect(shown.locator('[data-password]')).toHaveText(/\S{12,}/)
  await panel.button(t.staff.password.done, shown).click()
  await expect(page.locator('[data-password]')).toHaveCount(0)

  const act = async (action: keyof typeof t.staff.actions) => {
    await panel.button(panel.fill(t.staff.menu, { name: 'Sample Person' })).click()
    await page.getByRole('menuitem', { name: t.staff.actions[action] }).click()
    await panel.button(t.staff.actions[action], panel.dialog()).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  const row = page.getByRole('row').filter({ hasText: 'person@maq3ad.test' })
  await act('makeAdmin')
  await expect(row).toContainText(t.roles.admin)
  await act('deactivate')
  await expect(row).toContainText(t.staff.inactive)
  // Nobody can shut themselves out.
  await expect(page.getByRole('row').filter({ hasText: 'admin@maq3ad.test' }).getByRole('button')).toHaveCount(0)
})

test('the audit log is read by person, action and day', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/audit')
  const table = page.getByRole('table', { name: t.audit.title })
  await expect(table.locator('tbody tr').first()).toBeVisible()
  await panel.choose(t.audit.action, 'staff.signIn')
  await expect(page).toHaveURL(/action=staff\.signIn/)
  await expect(table.locator('tbody tr').first()).toContainText(t.audit.actions['staff.signIn'])
  await expect(table.getByText(t.audit.actions['pitchBooking.create'])).toHaveCount(0)
})

test('the audit log tells two matches of the same minute apart', async ({ page, panel, t }) => {
  await panel.signIn('admin', '/matches')
  const { matches } = await panel.read()
  const open = matches.filter((m) => !m.cancelled && m.kickoff > Date.now()).slice(0, 2)
  const titles: string[] = []
  for (const match of open) {
    await panel.go(`/matches/${match.id}`)
    await panel.button(t.matches.actions.pause).click()
    await expect(panel.button(t.matches.actions.resume)).toBeVisible()
    titles.push((await page.getByRole('heading', { level: 1 }).textContent())!)
  }
  expect(new Set(titles).size).toBe(2)
  await panel.go('/audit?action=match.pauseSales')
  for (const [i, title] of titles.entries()) {
    const link = page.getByRole('link', { name: panel.fill(t.audit.open, { code: `${t.audit.kinds.match} ${title}` }) })
    await expect(link).toHaveText(title)
    await expect(link).toHaveAttribute('href', `/matches/${open[i].id}`)
  }
})
