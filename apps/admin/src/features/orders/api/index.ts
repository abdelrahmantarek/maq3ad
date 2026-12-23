import { isMock } from '../../../lib/api'
import { http } from './http'
import { mock } from './mock'
import type { OrdersApi } from './types'

export const ordersApi: OrdersApi = isMock ? mock : http
export * from './types'
