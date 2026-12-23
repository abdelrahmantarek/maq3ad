import { api, query } from '../../../lib/api'
import type { GateApi } from './types'

export const http: GateApi = {
  checkIn: (input) => api('/check-in', { method: 'POST', body: input }),
  stats: (matchId, signal) => api(`/check-in/stats${query({ matchId })}`, { signal }),
}
