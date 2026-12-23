import { api } from '../../../lib/api'
import type { CustomersApi } from './types'

export const http: CustomersApi = {
  search: (input, signal) => api('/customers/search', { method: 'POST', body: input, signal }),
  get: (id, signal) => api(`/customers/${id}`, { signal }),
  reveal: (id) => api(`/customers/${id}/reveal`, { method: 'POST' }),
  export: (id) => api(`/customers/${id}/export`, { method: 'POST' }),
  erase: (id, reason) => api(`/customers/${id}/erase`, { method: 'POST', body: { confirm: 'ERASE', reason } }),
}
