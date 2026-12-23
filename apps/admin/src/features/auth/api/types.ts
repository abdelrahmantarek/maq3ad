import type { Role } from '../../../lib/contract'

export type PanelUser = {
  id: string
  name: string
  email: string
  role: Role
  /** The password was handed over by somebody else: nothing opens until its owner has replaced it. */
  mustChangePassword: boolean
}
export type PanelSession = { user: PanelUser | null; demo: boolean; serverTime: string }
export type LoginStep = 'twoFactor' | 'twoFactorSetup'
export type TwoFactorSetup = { sharedKey: string; otpauthUri: string; qrSvg: string }
export type Verified = { user: PanelUser; recoveryCodes: string[] | null }

export interface AuthApi {
  session(signal?: AbortSignal): Promise<PanelSession>
  login(email: string, password: string): Promise<{ step: LoginStep }>
  setupTwoFactor(): Promise<TwoFactorSetup>
  verify(code: string): Promise<Verified>
  logout(): Promise<void>
  /** Ends the other sessions of the account and keeps this one. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>
  /** Development servers only: the current code of a seeded account. */
  developmentCode(email: string): Promise<string>
}
