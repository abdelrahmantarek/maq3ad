import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { CustomersApi } from './types'

export const customersApi: CustomersApi = isMock ? mock : http
export * from './types'
