import { api } from '../../../lib/api'
import type { StadiumsApi } from './types'

export const http: StadiumsApi = {
  list: (signal) => api('/stadiums', { signal }),
  get: (id, signal) => api(`/stadiums/${id}`, { signal }),
  update: (id, changes) => api(`/stadiums/${id}`, { method: 'PATCH', body: changes }),
}
