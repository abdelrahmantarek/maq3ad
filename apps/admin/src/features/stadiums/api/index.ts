import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { StadiumsApi } from './types'

export const stadiumsApi: StadiumsApi = isMock ? mock : http
export * from './types'
