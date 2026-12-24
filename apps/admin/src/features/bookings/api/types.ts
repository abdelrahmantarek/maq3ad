import type { Contact, HistoryEntry, Localized, Paged, PanelCustomerRef, PaymentInfo, Pricing } from '../../../lib/contract'

export type PitchBookingStatus = 'held' | 'pendingPayment' | 'confirmed' | 'cancelled' | 'expired' | 'completed' | 'noShow'

export type PanelBookingEvent = {
  id: string
  code: string
  pitchId: string
  startsAt: string
  endsAt: string
  slots: number
  status: PitchBookingStatus
  source: 'online' | 'panel'
  customer: PanelCustomerRef | null
  totalMinor: number
  paid: boolean
  deadlineAt: string | null
  note: string | null
  version: number
}

export type PanelBooking = PanelBookingEvent & {
  pitch: { id: string; name: Localized; facility: Localized }
  timeZone: string
  pricing: Pricing
  players: number | null
  payment: PaymentInfo | null
  refundableMinor: number
  refundedMinor: number | null
  createdAt: string
  confirmedAt: string | null
  cancelledAt: string | null
  /** Set only while staff can record whether the customer came: when that ends. */
  attendanceOpenUntil: string | null
  history: HistoryEntry<PitchBookingStatus>[]
}

export type BookingSearch = {
  q?: string
  status?: PitchBookingStatus[]
  pitchId?: string
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export type NewBooking = {
  pitchId: string
  startsAt: string
  slots: number
  customer: Contact
  paid: boolean
  note?: string
  informedOfPolicies: true
  requestId: string
}

export type MoveBooking = { pitchId?: string; startsAt: string; reason: string; version: number; requestId: string }
export type CancelBooking = { reason: string; version: number; requestId: string }

export type ContactChange = Contact & { version: number }

export interface BookingsApi {
  search(input: BookingSearch, signal?: AbortSignal): Promise<Paged<PanelBookingEvent>>
  get(id: string, signal?: AbortSignal): Promise<PanelBooking>
  create(input: NewBooking): Promise<PanelBooking>
  move(id: string, input: MoveBooking): Promise<PanelBooking>
  cancel(id: string, input: CancelBooking): Promise<PanelBooking>
  markPaid(id: string, version: number): Promise<PanelBooking>
  complete(id: string, version: number): Promise<PanelBooking>
  noShow(id: string, version: number): Promise<PanelBooking>
  revealPhone(id: string): Promise<{ phone: string }>
  correctContact(id: string, change: ContactChange): Promise<PanelBooking>
  /** Only for a booking without an account; otherwise the customer is erased instead. */
  eraseContact(id: string, reason: string): Promise<PanelBooking>
}
