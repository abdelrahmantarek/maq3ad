import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { GateApi } from './types'

export const gateApi: GateApi = isMock ? mock : http
export * from './types'
