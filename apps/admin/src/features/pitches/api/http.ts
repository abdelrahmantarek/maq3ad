import { api } from '../../../lib/api'
import type { PitchesApi } from './types'

export const http: PitchesApi = {
  list: (signal) => api('/pitches', { signal }),
  update: (id, changes) => api(`/pitches/${id}`, { method: 'PATCH', body: changes }),
}
