import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { AuditApi } from './types'

export const auditApi: AuditApi = isMock ? mock : http
export * from './types'
