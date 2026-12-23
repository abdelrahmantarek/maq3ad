import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { OverviewApi } from './types'

export const overviewApi: OverviewApi = isMock ? mock : http
export * from './types'
