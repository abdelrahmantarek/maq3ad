import { api } from '../../../lib/api'
import type { BookingLimits, PitchesApi } from './types'

type PublicPitch = { maxSlots: number; policy: { bookAheadDays: number } }

export const http: PitchesApi = {
  list: (signal) => api('/pitches', { signal }),
  update: (id, changes) => api(`/pitches/${id}`, { method: 'PATCH', body: changes }),
  // The rules a customer sees on the site are the ones staff book by; the staff API does not repeat them.
  limits: async (slug, signal): Promise<BookingLimits> => {
    const { maxSlots, policy } = await api<PublicPitch>(`/pitches/${slug}`, { signal }, '/api/app/v1')
    return { maxSlots, bookAheadDays: policy.bookAheadDays }
  },
}
