import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { BookingsApi } from './types'

export const bookingsApi: BookingsApi = isMock ? mock : http
export * from './types'
