import type { Localized } from '../../../lib/contract'

export type Sport = 'football5' | 'football7' | 'padel' | 'tennis' | 'basketball'
export type Surface = 'turf' | 'hard' | 'clay' | 'wood'
export type Amenity = 'parking' | 'showers' | 'lights' | 'cafe' | 'lockers' | 'balls' | 'ac' | 'wifi'
/** `city.en` is what customers filter by: every area of a city spells it alike. */
export type Area = { id: string; slug: string; name: Localized; city: Localized }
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
  description: Localized
  facility: Facility
  sport: Sport
  surface: Surface
  indoor: boolean
  players: number
  offPeak: SlotPrice
  peak: SlotPrice
  fromTotalMinor: number
  feeRatePercent: number
  currency: 'SAR'
  active: boolean
  openingHours: OpeningHours[]
  peakRules: PeakRule[]
  /** The length of one slot; prices are per slot. */
  slotMinutes: number
  /** Consecutive slots one booking may take, and how many days ahead it may be. */
  maxSlots: number
  bookAheadDays: number
  version: number
}

export type AreaFields = { name: Localized; city: Localized }
export type FacilityFields = { name: Localized; address: Localized; areaId: string; amenities: Amenity[] }
export type PitchFields = {
  name: Localized
  description: Localized
  sport: Sport
  surface: Surface
  indoor: boolean
  players: number
  priceMinor: number
  peakPriceMinor: number
  slotMinutes: number
  maxSlots: number
  openingHours: OpeningHours[]
  peakRules: PeakRule[]
}

/** Something new. The id of the request lets a lost answer be asked for again. */
export type New<Fields> = Fields & { requestId: string }
/** Only what is sent changes. */
export type PitchChanges = Partial<PitchFields> & { active?: boolean; version: number }

export interface PitchesApi {
  list(signal?: AbortSignal): Promise<PanelPitch[]>
  create(input: New<PitchFields & { facilityId: string }>): Promise<PanelPitch>
  update(id: string, changes: PitchChanges): Promise<PanelPitch>
  areas(signal?: AbortSignal): Promise<Area[]>
  createArea(input: New<AreaFields>): Promise<Area>
  updateArea(id: string, changes: Partial<AreaFields>): Promise<Area>
  facilities(signal?: AbortSignal): Promise<Facility[]>
  createFacility(input: New<FacilityFields>): Promise<Facility>
  updateFacility(id: string, changes: Partial<FacilityFields>): Promise<Facility>
}
