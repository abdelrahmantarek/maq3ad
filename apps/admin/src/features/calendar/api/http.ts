import { api, apiConditional, query } from '../../../lib/api'
import type { CalendarApi } from './types'

export const http: CalendarApi = {
  calendar: (q, etag, signal) =>
    apiConditional(
      `/calendar${query({ from: q.from, days: q.days, facilityId: q.facilityId, pitchId: q.pitchId, includeEnded: q.includeEnded })}`,
      { etag, signal },
    ),
  month: (q, signal) =>
    api(`/calendar/month${query({ month: q.month, facilityId: q.facilityId, pitchId: q.pitchId })}`, { signal }),
  facilities: (signal) => api('/facilities', { signal }),
  createBlock: (input) => api('/pitch-blocks', { method: 'POST', body: input }),
  removeBlock: (id) => api(`/pitch-blocks/${id}`, { method: 'DELETE' }),
}
