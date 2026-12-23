import type { Role } from '../../../lib/contract'

export type PanelStaff = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  twoFactorEnabled: boolean
  lastLoginAt: string | null
}

export type StaffChanges = { role?: Role; active?: boolean; resetTwoFactor?: true }

export interface StaffApi {
  list(signal?: AbortSignal): Promise<PanelStaff[]>
  create(input: { name: string; email: string; role: Role }): Promise<{ staff: PanelStaff; temporaryPassword: string }>
  update(id: string, changes: StaffChanges): Promise<PanelStaff>
}
