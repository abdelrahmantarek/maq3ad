import { api } from '../../../lib/api'
import type { StaffApi } from './types'

export const http: StaffApi = {
  list: (signal) => api('/staff', { signal }),
  create: (input) => api('/staff', { method: 'POST', body: input }),
  update: (id, changes) => api(`/staff/${id}`, { method: 'PATCH', body: changes }),
}
