import type { Localized } from '../../../lib/contract'
import type { StadiumRef } from '../../matches/api/types'

export type StadiumCategory = { id: number; name: Localized; color: string; seats: number }

export type PanelStadium = StadiumRef & {
  /** Those of the current layout. */
  categories: StadiumCategory[]
  /** The layout new matches are planned with. */
  layoutVersion: string
  /** Every seat, and those that are not in a closed block. */
  seatCount: number
  sellableSeats: number
  /** Off: no new matches, and the existing ones go on. */
  active: boolean
  /** Neither cancelled nor over, on any version of the layout. */
  upcomingMatches: number
  version: number
}

export type LayoutVersion = {
  layoutVersion: string
  seatCount: number
  createdAt: string
  /** Null when the layout came with the application. */
  createdBy: string | null
  upcomingMatches: number
}

export type PanelStadiumDetail = PanelStadium & {
  /** Newest first, the current one included. */
  versions: LayoutVersion[]
}

export type StadiumChanges = { name?: Localized; city?: Localized; active?: boolean; version: number }

export interface StadiumsApi {
  list(signal?: AbortSignal): Promise<PanelStadium[]>
  get(id: string, signal?: AbortSignal): Promise<PanelStadiumDetail>
  update(id: string, changes: StadiumChanges): Promise<PanelStadiumDetail>
}
