import { api } from '../../../lib/api'
import type { BookingsApi } from './types'

export const http: BookingsApi = {
  search: (input, signal) => api('/pitch-bookings/search', { method: 'POST', body: input, signal }),
  get: (id, signal) => api(`/pitch-bookings/${id}`, { signal }),
  create: (input) => api('/pitch-bookings', { method: 'POST', body: input }),
  move: (id, input) => api(`/pitch-bookings/${id}/move`, { method: 'POST', body: input }),
  cancel: (id, input) => api(`/pitch-bookings/${id}/cancel`, { method: 'POST', body: input }),
  markPaid: (id, version) => api(`/pitch-bookings/${id}/mark-paid`, { method: 'POST', body: { version } }),
  complete: (id, version) => api(`/pitch-bookings/${id}/complete`, { method: 'POST', body: { version } }),
  noShow: (id, version) => api(`/pitch-bookings/${id}/no-show`, { method: 'POST', body: { version } }),
  revealPhone: (id) => api(`/pitch-bookings/${id}/reveal-phone`, { method: 'POST' }),
  correctContact: (id, change) => api(`/pitch-bookings/${id}/contact`, { method: 'PATCH', body: change }),
  eraseContact: (id, reason) => api(`/pitch-bookings/${id}/erase-contact`, { method: 'POST', body: { confirm: 'ERASE', reason } }),
}
