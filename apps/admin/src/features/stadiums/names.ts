import type { Localized } from '../../lib/contract'

export type Names = { name: Localized; city: Localized }

export const namesComplete = ({ name, city }: Names) => [name.ar, name.en, city.ar, city.en].every((text) => text.trim() !== '')
