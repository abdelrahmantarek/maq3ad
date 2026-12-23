import type { Paged } from '../../../lib/contract'
import type { PanelBookingEvent } from '../../bookings/api/types'
import type { PanelTicketOrder } from '../../orders/api/types'

export type PanelCustomer = {
  id: string
  kind: 'guest' | 'member'
  name: string | null
  emailMasked: string | null
  phoneMasked: string | null
  createdAt: string
  bookings: number
  lastActivityAt: string | null
}

export type PanelCustomerDetail = PanelCustomer & {
  ticketOrders: PanelTicketOrder[]
  pitchBookings: PanelBookingEvent[]
}

export interface CustomersApi {
  search(input: { q?: string; page?: number; pageSize?: number }, signal?: AbortSignal): Promise<Paged<PanelCustomer>>
  get(id: string, signal?: AbortSignal): Promise<PanelCustomerDetail>
  reveal(id: string): Promise<{ email: string | null; phone: string | null }>
  export(id: string): Promise<unknown>
  erase(id: string, reason: string): Promise<void>
}
