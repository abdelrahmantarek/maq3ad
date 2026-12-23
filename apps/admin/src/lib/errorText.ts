import type { Dictionary } from '../i18n'
import { ApiError } from './api/problem'

/** What to tell the person. Known codes have our own words; new ones fall back to the server's. */
export function errorText(error: unknown, t: Dictionary): string {
  if (!(error instanceof ApiError)) return t.errors.unknown
  const known = (t.errors as Record<string, string>)[error.code]
  return known ?? (error.message || t.errors.unknown)
}
