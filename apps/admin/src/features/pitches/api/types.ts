import type { Localized } from '../../../lib/contract'

export type Sport = 'football5' | 'football7' | 'padel' | 'tennis' | 'basketball'
export type Surface = 'turf' | 'hard' | 'clay' | 'wood'
export type Amenity = 'parking' | 'showers' | 'lights' | 'cafe' | 'lockers' | 'balls' | 'ac' | 'wifi'
export type Area = { id: string; slug: string; name: Localized }
export type Facility = {
  id: string
  slug: string
  name: Localized
  area: Area
  address: Localized
  timeZone: string
  amenities: Amenity[]
}
export type SlotPrice = { priceMinor: number; feeMinor: number; totalMinor: number }
/** weekday 0 = Sunday; `closes` may be "24:00" or run past midnight ("02:00"). */
export type OpeningHours = { weekday: number; opens: string; closes: string }
export type PeakRule = { weekdays: number[]; from: string; to: string }

export type PanelPitch = {
  id: string
  slug: string
  name: Localized
  facility: Facility
  sport: Sport
  surface: Surface
  indoor: boolean
  players: number
  offPeak: SlotPrice
  peak: SlotPrice
  fromTotalMinor: number
  feeRatePercent: number
  currency: 'EGP'
  active: boolean
  openingHours: OpeningHours[]
  peakRules: PeakRule[]
  version: number
}

export type PitchChanges = {
  priceMinor?: number
  peakPriceMinor?: number
  active?: boolean
  openingHours?: OpeningHours[]
  peakRules?: PeakRule[]
  version: number
}

/** How long and how far ahead a pitch can be booked. The server checks both again. */
export type BookingLimits = { maxSlots: number; bookAheadDays: number }

export interface PitchesApi {
  list(signal?: AbortSignal): Promise<PanelPitch[]>
  update(id: string, changes: PitchChanges): Promise<PanelPitch>
  limits(slug: string, signal?: AbortSignal): Promise<BookingLimits>
}
