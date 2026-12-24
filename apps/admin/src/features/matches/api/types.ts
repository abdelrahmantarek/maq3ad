import type { Localized, Paged } from '../../../lib/contract'

export type Team = { id: string; slug: string; name: Localized; short: string; colors: [string, string] }
export type Competition = { id: string; slug: string; name: Localized }
export type StadiumRef = { id: string; slug: string; name: Localized; city: Localized; timeZone: string }
/** A stadium as the match form needs it: with the seat categories that get a price. */
export type PanelStadium = StadiumRef & { categories: { id: number; name: Localized; color: string; seats: number }[] }
export type SalesStatus = 'scheduled' | 'onSale' | 'soldOut' | 'closed' | 'finished' | 'cancelled'

export type MatchCategory = {
  id: number
  name: Localized
  color: string
  priceMinor: number
  feeMinor: number
  totalMinor: number
  seatsLeft: number
}

export type PanelMatch = {
  id: string
  slug: string
  competition: Competition
  round: Localized | null
  home: Team
  away: Team
  stadium: StadiumRef
  kickoffAt: string
  salesStatus: SalesStatus
  salesOpenAt: string
  salesCloseAt: string
  fromTotalMinor: number | null
  seatsLeft: number | null
  currency: 'SAR'
  categories: MatchCategory[]
  salesPaused: boolean
  sold: number
  held: number
  revenueMinor: number
  version: number
}

export type MatchSales = {
  matchId: string
  seatCount: number
  sold: number
  held: number
  available: number
  revenueMinor: number
  checkedIn: number
  byCategory: { categoryId: number; name: Localized; seats: number; sold: number; held: number; revenueMinor: number }[]
  byDay: { date: string; tickets: number; revenueMinor: number }[]
}

export type MatchList = { status?: SalesStatus | null; from?: string | null; to?: string | null; page?: number; pageSize?: number }

export type NewMatch = {
  competitionId: string
  round?: Localized
  homeTeamId: string
  awayTeamId: string
  stadiumId: string
  kickoffAt: string
  salesOpenAt?: string
  salesCloseAt?: string
  prices: { categoryId: number; priceMinor: number }[]
}

export type MatchChanges = {
  kickoffAt?: string
  salesOpenAt?: string
  salesCloseAt?: string
  salesPaused?: boolean
  prices?: { categoryId: number; priceMinor: number }[]
  reason?: string
  version: number
}

export interface MatchesApi {
  list(query: MatchList, signal?: AbortSignal): Promise<Paged<PanelMatch>>
  get(id: string, signal?: AbortSignal): Promise<PanelMatch>
  create(input: NewMatch): Promise<PanelMatch>
  update(id: string, changes: MatchChanges): Promise<PanelMatch>
  cancel(id: string, input: { reason: string; version: number; requestId: string }): Promise<PanelMatch>
  sales(id: string, signal?: AbortSignal): Promise<MatchSales>
  teams(signal?: AbortSignal): Promise<Team[]>
  competitions(signal?: AbortSignal): Promise<Competition[]>
  stadiums(signal?: AbortSignal): Promise<PanelStadium[]>
}
