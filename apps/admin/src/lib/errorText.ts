import type { Dictionary } from '../i18n'
import { ApiError } from './api/problem'

/** What to tell the person. Known codes have our own words; new ones fall back to the server's. */
export function errorText(error: unknown, t: Dictionary): string {
  if (!(error instanceof ApiError)) return t.errors.unknown
  const text = (t.errors as Record<string, string>)[error.code] ?? (error.message || t.errors.unknown)
  if (error.fieldErrors.length === 0) return text
  // Which value was refused and why; the server words these in the language of the request.
  return [text, ...new Set(error.fieldErrors.map((field) => field.message).filter(Boolean))].join(' ')
}
