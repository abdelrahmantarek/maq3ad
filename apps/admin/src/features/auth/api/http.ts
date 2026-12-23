import { api, query } from '../../../lib/api'
import type { AuthApi } from './types'

export const http: AuthApi = {
  session: (signal) => api('/auth/session', { signal }),
  login: (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }),
  setupTwoFactor: () => api('/auth/2fa/setup', { method: 'POST' }),
  verify: (code) => api('/auth/2fa/verify', { method: 'POST', body: { code } }),
  logout: () => api('/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) =>
    api('/auth/password', { method: 'POST', body: { currentPassword, newPassword } }),
  developmentCode: async (email) => {
    const { code } = await api<{ code: string }>(`/totp${query({ email })}`, {}, '/api/dev')
    return code
  },
}
