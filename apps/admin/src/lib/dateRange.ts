import { isDateKey } from './time'

/** The first and last day a list is limited to, read from its filters, and whether they stand the wrong way round. */
export function dateRangeOf(filters: { get: (name: string) => string | null }): { from?: string; to?: string; reversed: boolean } {
  const read = (name: string) => {
    const value = filters.get(name)
    return isDateKey(value) ? value : undefined
  }
  const [from, to] = [read('from'), read('to')]
  return { from, to, reversed: !!from && !!to && from > to }
}
