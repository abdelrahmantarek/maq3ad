import { api } from '../../../lib/api'
import type { OrdersApi } from './types'

export const http: OrdersApi = {
  search: (input, signal) => api('/ticket-orders/search', { method: 'POST', body: input, signal }),
  get: (id, signal) => api(`/ticket-orders/${id}`, { signal }),
  cancel: (id, input) => api(`/ticket-orders/${id}/cancel`, { method: 'POST', body: input }),
  revealPhone: (id) => api(`/ticket-orders/${id}/reveal-phone`, { method: 'POST' }),
  correctContact: (id, change) => api(`/ticket-orders/${id}/contact`, { method: 'PATCH', body: change }),
}
