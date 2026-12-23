import { api, query } from '../../../lib/api'
import type { OverviewApi } from './types'

export const http: OverviewApi = {
  pitches: (days, signal) => api(`/pitches/overview${query({ days })}`, { signal }),
  matches: (days, signal) => api(`/matches/overview${query({ days })}`, { signal }),
}
