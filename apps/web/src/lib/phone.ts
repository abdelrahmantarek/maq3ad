import { displayPhone, toE164 } from "@maq3ad/controls/phone";

export { toLatinDigits } from "@maq3ad/controls/phone";

/** The country of a number that names none, and the one a phone field starts on. */
export const homeCountry = "SA";

/**
 * Accepts the text of a phone field ("+966 050 123 4567") and the other ways people write a
 * number (00966…, Arabic digits, spaces and dashes) and returns E.164, or null when it cannot
 * be a phone number. A number without a country code is taken as Saudi.
 */
export function normalizePhone(input: string): string | null {
  return toE164(input, homeCountry);
}

/** +966501234567 → "+966 50 123 4567". Show it inside <bdi dir="ltr">. */
export function formatPhone(e164: string): string {
  return displayPhone(e164);
}
