import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Filters of a list, kept in the address. Never put typed search text here: it may be a name
 * or a phone number, and addresses end up in histories and logs.
 */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const set = useCallback(
    (changes: Record<string, string | null>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          // Another filter means another list, so it starts at its first page again.
          if (!('page' in changes) && !('open' in changes)) next.delete('page')
          for (const [name, value] of Object.entries(changes)) {
            if (value) next.set(name, value)
            else next.delete(name)
          }
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )
  return { get: (name: string) => params.get(name), page: Math.max(1, Number(params.get('page')) || 1), set }
}
