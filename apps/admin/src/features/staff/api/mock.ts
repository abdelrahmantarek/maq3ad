import { newRequestId } from '../../../lib/api/client'
import { fail, found, isoOrNull, mockCall, writeAudit, type MockDb } from '../../../mock/db'
import type { StoredStaff } from '../../../mock/state'
import type { PanelStaff, StaffApi } from './types'

const view = ({ id, name, email, role, active, twoFactorEnabled, lastLoginAt }: StoredStaff): PanelStaff => ({
  id, name, email, role, active, twoFactorEnabled, lastLoginAt: isoOrNull(lastLoginAt),
})

const subject = (id: string) => ({ kind: 'staff', id, code: null })

/** The panel must never be left without someone who can manage it. */
function isLastAdmin(db: MockDb, id: string): boolean {
  return !db.staff.all().some((s) => s.id !== id && s.role === 'admin' && s.active)
}

export const mock: StaffApi = {
  list: (signal) => mockCall('admin', (db) => db.staff.all().map(view), signal),

  create: (input) =>
    mockCall('admin', (db, actor) => {
      const email = input.email.trim().toLowerCase()
      if (db.staff.all().some((s) => s.email === email)) fail(409, 'email_taken')
      const staff = db.staff.put({
        id: newRequestId(),
        name: input.name.trim(),
        email,
        role: input.role,
        active: true,
        secret: null,
        twoFactorEnabled: false,
        recoveryCodes: [],
        mustChangePassword: true,
        lastLoginAt: null,
      })
      writeAudit(db, actor, 'staff.create', subject(staff.id))
      return { staff: view(staff), temporaryPassword: `${newRequestId().slice(0, 6)}-${newRequestId().slice(0, 6)}` }
    }),

  update: (id, changes) =>
    mockCall('admin', (db, actor) => {
      const staff = found(db.staff.get(id))
      const loses = changes.active === false || changes.role === 'staff'
      if (loses && staff.role === 'admin' && isLastAdmin(db, id)) fail(409, 'last_admin')
      const updated = db.staff.put({
        ...staff,
        role: changes.role ?? staff.role,
        active: changes.active ?? staff.active,
        ...(changes.resetTwoFactor ? { twoFactorEnabled: false, secret: null, recoveryCodes: [] } : {}),
      })
      const action = changes.resetTwoFactor ? 'staff.resetTwoFactor' : changes.role ? 'staff.changeRole' : changes.active ? 'staff.activate' : 'staff.deactivate'
      writeAudit(db, actor, action, subject(id))
      return view(updated)
    }),
}
