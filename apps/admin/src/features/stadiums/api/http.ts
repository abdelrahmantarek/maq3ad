import { api } from '../../../lib/api'
import type { StadiumsApi } from './types'

export const http: StadiumsApi = {
  list: (signal) => api('/stadiums', { signal }),
  get: (id, signal) => api(`/stadiums/${id}`, { signal }),
  create: (input) => api('/stadiums', { method: 'POST', body: input }),
  saveLayout: (id, input) => api(`/stadiums/${id}/layout`, { method: 'PUT', body: input }),
  update: (id, changes) => api(`/stadiums/${id}`, { method: 'PATCH', body: changes }),
}
