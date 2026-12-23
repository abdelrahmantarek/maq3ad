import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { MatchesApi } from './types'

export const matchesApi: MatchesApi = isMock ? mock : http
export * from './types'
