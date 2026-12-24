import type { Amenity, Sport, Surface } from './api/types'

/** What the server accepts of the catalogue (docs/api-contract.md, "Pitches" of the panel). */
export const AREA_NAME_LENGTH = 80
export const CITY_LENGTH = 80
export const NAME_LENGTH = 120
export const ADDRESS_LENGTH = 200
export const DESCRIPTION_LENGTH = 600
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 50
export const MAX_PRICE_MINOR = 100_000_00
/** Of any length but this the site would show customers a wrong price, so the server accepts no other. */
export const SLOT_MINUTES = 60
export const SLOT_COUNTS = [1, 2, 3, 4, 5, 6]

export const SPORTS: Sport[] = ['football5', 'football7', 'padel', 'tennis', 'basketball']
export const SURFACES: Surface[] = ['turf', 'hard', 'clay', 'wood']
export const AMENITIES: Amenity[] = ['parking', 'showers', 'lights', 'cafe', 'lockers', 'balls', 'ac', 'wifi']

/** The times a day opens and closes at, in minutes. */
export const WHOLE_HOURS = Array.from({ length: 24 }, (_, hour) => hour * 60)
