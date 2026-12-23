import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { AuthApi } from './types'

export const authApi: AuthApi = isMock ? mock : http
export * from './types'
