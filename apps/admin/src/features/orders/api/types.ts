import type { Contact, HistoryEntry, Localized, Paged, PanelCustomerRef, PaymentInfo, Pricing } from '../../../lib/contract'

export type OrderStatus = 'pendingPayment' | 'confirmed' | 'cancelled' | 'expired'

export type SeatLine = {
  seat: number
  block: string
  row: number
  number: number
  categoryId: number
  priceMinor: number
  feeMinor: number
  totalMinor: number
}

export type Ticket = {
  id: string
  code: string
  seat: SeatLine
  status: 'valid' | 'used' | 'cancelled'
  usedAt: string | null
}

export type PanelTicketOrder = {
  id: string
  code: string
  status: OrderStatus
  match: { id: string; slug: string; title: Localized; kickoffAt: string }
  seats: number
  totalMinor: number
  customer: PanelCustomerRef | null
  createdAt: string
  version: number
}

export type PanelTicketOrderDetail = PanelTicketOrder & {
  seatLines: SeatLine[]
  pricing: Pricing
  payment: PaymentInfo | null
  refundableMinor: number
  refundedMinor: number | null
  tickets: Ticket[]
  history: HistoryEntry<OrderStatus>[]
}

export type OrderSearch = { q?: string; status?: OrderStatus[]; matchId?: string; page?: number; pageSize?: number }

export interface OrdersApi {
  search(input: OrderSearch, signal?: AbortSignal): Promise<Paged<PanelTicketOrder>>
  get(id: string, signal?: AbortSignal): Promise<PanelTicketOrderDetail>
  cancel(id: string, input: { reason: string; version: number; requestId: string }): Promise<PanelTicketOrderDetail>
  revealPhone(id: string): Promise<{ phone: string }>
  correctContact(id: string, change: Contact & { version: number }): Promise<PanelTicketOrderDetail>
}
