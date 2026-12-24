import type { AuditEntry } from '../features/audit/api/types'
import type { PanelBlock } from '../features/calendar/api/types'
import type { PitchBookingStatus } from '../features/bookings/api/types'
import type { OrderStatus, SeatLine, Ticket } from '../features/orders/api/types'
import type { HistoryEntry, Localized, PaymentInfo, Pricing, Role } from '../lib/contract'
import type { StadiumDesign } from '@maq3ad/seatmap/design'
import type { StadiumLayout } from '@maq3ad/seatmap/core'
import type { StadiumCategory } from '../features/stadiums/api/types'
import type { PitchSeed } from './catalogue'

export type Person = { id: string | null; name: string; phone: string }

export type StoredBooking = {
  id: string
  code: string
  pitchId: string
  start: number
  end: number
  slots: number
  status: PitchBookingStatus
  source: 'online' | 'panel'
  person: Person | null
  pricing: Pricing
  players: number | null
  payment: PaymentInfo | null
  deadline: number | null
  note: string | null
  refundedMinor: number | null
  createdAt: number
  confirmedAt: number | null
  cancelledAt: number | null
  history: HistoryEntry<PitchBookingStatus>[]
  version: number
}

export type StoredPitch = PitchSeed & { slotMinutes: number; maxSlots: number; version: number }

export type StoredStadium = {
  id: string
  slug: string
  name: Localized
  city: Localized
  active: boolean
  /** The layout new matches are planned with. */
  layoutVersion: string
  version: number
}

/** One version of a stadium's layout; like the server, the mock never changes or removes one. */
export type StoredLayout = {
  id: string
  stadiumId: string
  layoutVersion: string
  seatCount: number
  categories: StadiumCategory[]
  design: StadiumDesign | null
  /** Null for the one that comes with the application; its file is only loaded when somebody looks at it. */
  document: StadiumLayout | null
  createdAt: number
  createdBy: string | null
}

export type StoredMatch = {
  id: string
  slug: string
  stadiumId: string
  /** The layout its seats are numbered by, whatever becomes of the stadium later. */
  layoutVersion: string
  competitionId: string
  round: Localized | null
  homeId: string
  awayId: string
  kickoff: number
  salesOpen: number
  salesClose: number
  salesPaused: boolean
  cancelled: boolean
  /** `soldAtMinor` keeps what the seeded seats were sold for, so a new price does not rewrite the past. */
  prices: { categoryId: number; priceMinor: number; soldAtMinor: number; seededSold: number; held: number }[]
  version: number
}

export type StoredOrder = {
  id: string
  code: string
  status: OrderStatus
  matchId: string
  seatLines: SeatLine[]
  pricing: Pricing
  payment: PaymentInfo | null
  deadline: number | null
  person: Person | null
  tickets: Ticket[]
  refundedMinor: number | null
  createdAt: number
  history: HistoryEntry<OrderStatus>[]
  version: number
}

export type StoredCustomer = {
  id: string
  kind: 'guest' | 'member'
  name: string | null
  email: string | null
  phone: string | null
  createdAt: number
  lastActivityAt: number | null
}

export type StoredStaff = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  secret: string | null
  twoFactorEnabled: boolean
  recoveryCodes: string[]
  /** Still has the password an admin handed over. */
  mustChangePassword: boolean
  lastLoginAt: number | null
}

export type StoredBlock = PanelBlock
/** As the server writes it down: names are looked up when the log is read. */
export type StoredAudit = Omit<AuditEntry, 'subject'> & { subject: Omit<AuditEntry['subject'], 'name'> }
