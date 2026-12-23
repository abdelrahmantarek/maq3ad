import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { StaffApi } from './types'

export const staffApi: StaffApi = isMock ? mock : http
export * from './types'
