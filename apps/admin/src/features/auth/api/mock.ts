import { newRequestId } from '../../../lib/api/client'
import { ApiError } from '../../../lib/api/problem'
import { latinDigits } from '../../../lib/format'
import { fail, isoOf, mockCall, writeAudit, type MockDb } from '../../../mock/db'
import { hashOf } from '../../../mock/hash'
import type { StoredStaff } from '../../../mock/state'
import { randomSecret, totp } from '../../../mock/totp'
import { isStrong } from '../password'
import type { AuthApi, PanelUser } from './types'

const asUser = (s: StoredStaff): PanelUser => ({
  id: s.id, name: s.name, email: s.email, role: s.role, mustChangePassword: s.mustChangePassword ?? false,
})

let failures = 0

function lock(): void {
  if (failures < 5) return
  failures = 0
  throw new ApiError({ status: 429, code: 'rate_limited', message: '' }, 20)
}

function pending(db: MockDb): StoredStaff {
  const staff = db.session && db.staff.get(db.session.staffId)
  if (!staff) fail(401, 'unauthenticated')
  return staff
}

/** Looks like a QR code and is not one: only the server draws real ones. The key below it works. */
function placeholderQr(seed: string): string {
  const size = 29
  const cells: string[] = []
  const finder = (x: number, y: number) =>
    [[0, 0], [size - 7, 0], [0, size - 7]].some(([fx, fy]) => x >= fx - 1 && x < fx + 8 && y >= fy - 1 && y < fy + 8)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!finder(x, y) && hashOf(`${seed}:${x}:${y}`) % 2 === 0) cells.push(`M${x} ${y}h1v1h-1z`)
    }
  }
  const eye = (x: number, y: number) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`
  const path = [eye(0, 0), eye(size - 7, 0), eye(0, size - 7), ...cells].join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${size + 4} ${size + 4}" shape-rendering="crispEdges"><path fill="#fff" d="M-2-2h${size + 4}v${size + 4}h-${size + 4}z"/><path fill="#000" fill-rule="evenodd" d="${path}"/></svg>`
}

export const mock: AuthApi = {
  session: (signal) =>
    mockCall('public', (db) => {
      const staff = db.session?.step === 'complete' ? db.staff.get(db.session.staffId) : undefined
      return { user: staff?.active ? asUser(staff) : null, demo: db.demo, serverTime: isoOf(Date.now()) }
    }, signal),

  // Any password of 8 characters works here, except one that contains "wrong".
  login: (email, password) =>
    mockCall('public', (db) => {
      lock()
      const staff = db.staff.all().find((s) => s.email === email.trim().toLowerCase())
      if (!staff || !staff.active || password.length < 8 || password.includes('wrong')) {
        failures++
        fail(401, 'invalid_credentials')
      }
      failures = 0
      const step = staff.twoFactorEnabled ? 'twoFactor' : 'twoFactorSetup'
      db.session = { staffId: staff.id, step }
      db.save()
      return { step } as const
    }),

  setupTwoFactor: () =>
    mockCall('public', (db) => {
      const staff = pending(db)
      if (db.session?.step !== 'twoFactorSetup') fail(403, 'forbidden')
      const secret = randomSecret()
      db.staff.put({ ...staff, secret })
      return {
        sharedKey: secret,
        otpauthUri: `otpauth://totp/Maq3ad:${encodeURIComponent(staff.email)}?secret=${secret}&issuer=Maq3ad`,
        qrSvg: placeholderQr(secret),
      }
    }),

  verify: (code) =>
    mockCall('public', async (db) => {
      const staff = pending(db)
      lock()
      const typed = latinDigits(code).replace(/[\s-]/g, '').toUpperCase()
      const steps = await Promise.all([-1, 0, 1].map((step) => totp(staff.secret ?? '', Date.now(), step)))
      const recovery = staff.recoveryCodes.find((c) => c.replace('-', '') === typed)
      if (!steps.includes(typed) && !recovery) {
        failures++
        fail(401, 'invalid_code')
      }
      failures = 0
      const firstTime = db.session?.step === 'twoFactorSetup'
      const codes = firstTime
        ? Array.from({ length: 10 }, () => newRequestId().slice(0, 10).toUpperCase().replace(/(.{5})/, '$1-'))
        : staff.recoveryCodes.filter((c) => c !== recovery)
      const updated = db.staff.put({ ...staff, twoFactorEnabled: true, recoveryCodes: codes, lastLoginAt: Date.now() })
      db.session = { staffId: staff.id, step: 'complete' }
      writeAudit(db, updated, firstTime ? 'staff.enableTwoFactor' : recovery ? 'staff.signInRecovery' : 'staff.signIn', { kind: 'staff', id: staff.id, code: null })
      db.save()
      return { user: asUser(updated), recoveryCodes: firstTime ? codes : null }
    }),

  logout: () =>
    mockCall('public', (db) => {
      db.session = null
      db.save()
    }),

  changePassword: (currentPassword, newPassword) =>
    mockCall('account', (db, actor) => {
      const refuse = (code: string) => fail(400, 'validation_failed', undefined, [{ field: 'newPassword', code, message: '' }])
      if (newPassword === currentPassword) refuse('same_password')
      if (currentPassword.includes('wrong')) fail(401, 'invalid_credentials')
      if (!isStrong(newPassword)) refuse('weak_password')
      db.staff.put({ ...actor, mustChangePassword: false })
      writeAudit(db, actor, 'staff.changePassword', { kind: 'staff', id: actor.id, code: null })
    }),

  developmentCode: (email) =>
    mockCall('public', (db) => {
      const staff = db.staff.all().find((s) => s.email === email.trim().toLowerCase())
      return staff?.secret ? totp(staff.secret, Date.now()) : fail(404, 'not_found')
    }),
}
