import { joinPhone, nationalForm, toE164 } from '@maq3ad/controls/phone'

/** The country of a number typed without one. */
export const HOME_COUNTRY = 'SA'

/** What a phone field holds (`+966 050 123 4567`) as E.164, or null when it is not a phone number. */
export const storedPhone = (typed: string): string | null => toE164(typed, HOME_COUNTRY)

/** A stored number the way a phone field holds it, written as its country writes it. */
export function typedPhone(stored: string): string {
  const parts = nationalForm(stored, HOME_COUNTRY)
  return parts ? joinPhone(parts.country, parts.national) : stored
}
