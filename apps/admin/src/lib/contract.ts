/** Types shared by several features, exactly as docs/api-contract.md names them. */
export type Localized = { ar: string; en: string }

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number }

export type Pricing = { subtotalMinor: number; feesMinor: number; totalMinor: number; currency: 'SAR' }

export type PaymentInfo = {
  id: string
  provider: 'demo' | 'onSite'
  status: 'pending' | 'succeeded' | 'refunded' | 'cancelled'
  amountMinor: number
  currency: 'SAR'
  attempts: number
}

export type Contact = { name: string; phone: string }

export type Role = 'admin' | 'staff'

/** `id` is null for a walk-in: a booking made by staff for someone without an account. */
export type PanelCustomerRef = { id: string | null; name: string; phoneMasked: string }

export type HistoryActor = 'customer' | 'staff' | 'system'

export type HistoryEntry<Status> = {
  at: string
  from: Status | null
  to: Status
  actor: HistoryActor
  actorName: string | null
  reason: string | null
  /** Something that changed no status; only bookings have these. */
  event?: 'paid' | 'contactCorrected' | 'changeAccepted' | null
}
