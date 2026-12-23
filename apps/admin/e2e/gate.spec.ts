import type { Panel } from './support'
import { expect, NOW, test } from './support'

const HOUR = 3_600_000

/** One ticket for every answer the gate can give. */
async function tickets(panel: Panel) {
  const { matches, tickets: all } = await panel.read()
  const now = Date.parse(NOW)
  const coming = matches.filter((m) => !m.cancelled && m.kickoff > now).sort((a, b) => a.kickoff - b.kickoff)
  const tonight = coming[0]
  const later = coming.find((m) => m.kickoff > now + 24 * HOUR && all.some((t) => t.matchId === m.id && t.status === 'valid'))
  const valid = all.filter((t) => t.matchId === tonight.id && t.status === 'valid')
  const cancelled = all.find((t) => t.status === 'cancelled')
  if (!later || valid.length < 2 || !cancelled) throw new Error('The seed lacks a ticket')
  return { tonight, later, valid, cancelled, early: all.find((t) => t.matchId === later.id && t.status === 'valid')! }
}

test('every answer of the gate is told apart by words, not only by colour', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/gate')
  const sample = await tickets(panel)
  const field = page.getByLabel(t.gate.code, { exact: true })
  const verdict = page.locator('[data-result]')
  const check = async (code: string, result: keyof typeof t.gate.results) => {
    await field.fill(code)
    await panel.button(t.gate.submit).click()
    await expect(verdict).toHaveAttribute('data-result', result)
    await expect(verdict).toContainText(t.gate.results[result].title)
    await expect(verdict).toBeInViewport({ ratio: 0.9 })
  }
  const inside = page.locator('[data-admitted]')
  await expect(inside).toHaveAttribute('data-admitted', /\d+/)
  const before = Number(await inside.getAttribute('data-admitted'))

  // Typed the way people type: small letters.
  await check(sample.valid[0].code.toLowerCase(), 'admitted')
  await expect(field).toHaveValue('')
  await expect(inside).toHaveAttribute('data-admitted', String(before + 1))
  await check(sample.valid[0].code, 'alreadyUsed')
  await check(sample.cancelled.code, 'cancelled')
  await check(sample.early.code, 'wrongMatch')
  await check('TK-0000-0000', 'invalid')
  await expect(field).toHaveValue('TK-0000-0000')
  await expect(inside).toHaveAttribute('data-admitted', String(before + 1))

  await page.getByLabel(t.gate.match, { exact: true }).selectOption(sample.tonight.id)
  await panel.go(`/gate?match=${sample.later.id}`)
  await expect(page.getByLabel(t.gate.match, { exact: true })).toHaveValue(sample.later.id)
  await check(sample.early.code, 'notYetOpen')
  await expect(page).not.toHaveURL(/TK-/)
})

test('a lost connection at the gate admits nobody twice', async ({ page, panel, t }) => {
  await panel.signIn('staff', '/gate')
  const { valid } = await tickets(panel)
  const field = page.getByLabel(t.gate.code, { exact: true })
  await panel.button(t.gate.submit).click()
  await expect(page.getByText(t.form.required)).toBeVisible()
  await field.fill(valid[1].code)
  await page.evaluate(() => window.__mqMock!.failNext('network_error', 0))
  await panel.button(t.gate.submit).click()
  await expect(page.getByText(t.errors.network_error)).toBeVisible()
  await expect(field).toHaveValue(valid[1].code)
  await panel.button(t.gate.submit).click()
  await expect(page.locator('[data-result]')).toHaveAttribute('data-result', 'admitted')
})
