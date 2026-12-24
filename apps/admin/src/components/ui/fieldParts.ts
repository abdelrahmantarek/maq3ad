import type { ReactNode } from 'react'
import { useText } from '../../lib/prefs'

export type FieldProps = { label: string; hint?: ReactNode; error?: string | null; optional?: boolean; className?: string }

/** The look of everything typed into or chosen from. */
export const box =
  'min-h-11 border bg-surface text-ink placeholder:text-muted disabled:bg-raised disabled:text-muted aria-[invalid=true]:border-bad'

/** A box that takes the whole width of its field. */
export const control = `${box} w-full rounded-lg px-3`

/** The hint or the error a field is described by. */
export const describe = (id: string, hint: unknown, error: unknown) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

/** What the list behind a select says besides its options. */
export function useListLabels() {
  const { t } = useText()
  return { search: t.actions.search, empty: t.states.empty, close: t.actions.close }
}
