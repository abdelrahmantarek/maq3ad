import type { Tone } from '../../components/ui/States'
import type { OrderStatus } from './api'

export const orderTone: Record<OrderStatus, Tone> = { pendingPayment: 'info', confirmed: 'good', cancelled: 'bad', expired: 'plain' }
