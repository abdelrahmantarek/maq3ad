import { api, query } from '../../../lib/api'
import type { AuthApi } from './types'

type DevelopmentCode = { code: string; usableAt: string; serverTime: string }

export const http: AuthApi = {
  session: (signal) => api('/auth/session', { signal }),
  login: (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }),
  setupTwoFactor: () => api('/auth/2fa/setup', { method: 'POST' }),
  verify: (code) => api('/auth/2fa/verify', { method: 'POST', body: { code } }),
  logout: () => api('/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) =>
    api('/auth/password', { method: 'POST', body: { currentPassword, newPassword } }),
  developmentCode: async (email) => {
    const { code, usableAt, serverTime } = await api<DevelopmentCode>(`/totp${query({ email })}`, {}, '/api/dev')
    // Each code works once. After a recent sign-in the server hands out the next one, a little early.
    const early = Date.parse(usableAt) - Date.parse(serverTime)
    if (early > 0) await new Promise((resolve) => setTimeout(resolve, early))
    return code
  },
}
