import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { CalendarApi } from './types'

export const calendarApi: CalendarApi = isMock ? mock : http
export * from './types'
