import { api, query } from '../../../lib/api'
import type { MatchesApi } from './types'

export const http: MatchesApi = {
  list: (q, signal) => api(`/matches${query(q)}`, { signal }),
  get: (id, signal) => api(`/matches/${id}`, { signal }),
  create: (input) => api('/matches', { method: 'POST', body: input }),
  update: (id, changes) => api(`/matches/${id}`, { method: 'PATCH', body: changes }),
  cancel: (id, input) => api(`/matches/${id}/cancel`, { method: 'POST', body: input }),
  sales: (id, signal) => api(`/matches/${id}/sales`, { signal }),
  teams: (signal) => api('/teams', { signal }),
  competitions: (signal) => api('/competitions', { signal }),
  stadiums: (signal) => api('/stadiums', { signal }),
}
