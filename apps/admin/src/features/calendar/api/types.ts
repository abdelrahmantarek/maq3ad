import type { Localized } from '../../../lib/contract'
import type { PanelBookingEvent } from '../../bookings/api/types'
import type { Facility, Sport } from '../../pitches/api/types'

export type PanelBlock = {
  id: string
  pitchId: string
  startsAt: string
  endsAt: string
  reason: string
  createdBy: string
}

export type CalendarResource = {
  pitchId: string
  name: Localized
  facility: Localized
  sport: Sport
  active: boolean
  slotMinutes: number
  hours: { date: string; opens: string | null; closes: string | null }[]
}

export type PanelCalendar = {
  timeZone: string
  from: string
  days: number
  serverTime: string
  resources: CalendarResource[]
  events: PanelBookingEvent[]
  blocks: PanelBlock[]
}

export type CalendarMonth = {
  timeZone: string
  days: { date: string; bookings: number; revenueMinor: number; blocks: number }[]
}

export type CalendarQuery = {
  from: string
  days: 1 | 7
  facilityId?: string | null
  pitchId?: string | null
  includeEnded?: boolean
}

export type MonthQuery = { month: string; facilityId?: string | null; pitchId?: string | null }

export type NewBlock = { pitchId: string; startsAt: string; endsAt: string; reason: string; requestId: string }

export interface CalendarApi {
  /** `null` when nothing changed since `etag`. */
  calendar(
    query: CalendarQuery,
    etag: string | null,
    signal?: AbortSignal,
  ): Promise<{ data: PanelCalendar; etag: string | null } | null>
  month(query: MonthQuery, signal?: AbortSignal): Promise<CalendarMonth>
  facilities(signal?: AbortSignal): Promise<Facility[]>
  createBlock(input: NewBlock): Promise<PanelBlock>
  removeBlock(id: string): Promise<void>
}
