import { api, query } from '../../../lib/api'
import type { AuditApi } from './types'

export const http: AuditApi = {
  list: (q, signal) => api(`/audit${query(q)}`, { signal }),
}
