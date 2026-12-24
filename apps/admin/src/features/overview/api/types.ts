import type { Localized } from '../../../lib/contract'

export type OverviewDays = 7 | 30 | 90

export type PitchesOverview = {
  from: string
  to: string
  currency: 'SAR'
  totals: { bookings: number; revenueMinor: number; cancelled: number; noShow: number; occupancyPercent: number }
  byDay: { date: string; bookings: number; revenueMinor: number }[]
  byPitch: { pitchId: string; name: Localized; bookings: number; revenueMinor: number; occupancyPercent: number }[]
  byHour: { hour: number; bookings: number }[]
}

export type MatchesOverview = {
  upcoming: number
  ticketsSold: number
  revenueMinor: number
  currency: 'SAR'
  byMatch: { matchId: string; title: Localized; kickoffAt: string; sold: number; seatCount: number; revenueMinor: number }[]
  byDay: { date: string; tickets: number; revenueMinor: number }[]
}

export interface OverviewApi {
  pitches(days: OverviewDays, signal?: AbortSignal): Promise<PitchesOverview>
  matches(days: OverviewDays, signal?: AbortSignal): Promise<MatchesOverview>
}
