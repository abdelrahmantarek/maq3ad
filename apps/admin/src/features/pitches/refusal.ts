import type { Dictionary } from '../../i18n'
import { isApiError } from '../../lib/api'

/** What the server has against a field, in its own words, which are in the language of the request. */
export function refusal(error: unknown, field: string, t: Dictionary): string | null {
  const refused = isApiError(error) ? error.fieldErrors.find((e) => e.field === field) : undefined
  return refused ? refused.message || t.pitches.problems.refused : null
}
