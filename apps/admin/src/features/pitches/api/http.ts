import { api } from '../../../lib/api'
import type { PitchesApi } from './types'

export const http: PitchesApi = {
  list: (signal) => api('/pitches', { signal }),
  create: (input) => api('/pitches', { method: 'POST', body: input }),
  update: (id, changes) => api(`/pitches/${id}`, { method: 'PATCH', body: changes }),
  areas: (signal) => api('/areas', { signal }),
  createArea: (input) => api('/areas', { method: 'POST', body: input }),
  updateArea: (id, changes) => api(`/areas/${id}`, { method: 'PATCH', body: changes }),
  facilities: (signal) => api('/facilities', { signal }),
  createFacility: (input) => api('/facilities', { method: 'POST', body: input }),
  updateFacility: (id, changes) => api(`/facilities/${id}`, { method: 'PATCH', body: changes }),
}
