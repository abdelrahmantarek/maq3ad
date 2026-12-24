import type { BuilderState } from './builder'

/** Work in the builder, kept until the tab closes. `base` is the layout it started from. */
export type Draft = { base: string | null; state: BuilderState }

const FORMAT = 1
const keyOf = (stadiumId: string | null) => `mq-panel.stadium-draft:${stadiumId ?? 'new'}`

export function readDraft(stadiumId: string | null): Draft | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(stadiumId)) ?? 'null') as (Draft & { format?: number }) | null
    return saved?.format === FORMAT ? { base: saved.base, state: saved.state } : null
  } catch {
    return null
  }
}

export function writeDraft(stadiumId: string | null, draft: Draft | null): void {
  try {
    if (draft) sessionStorage.setItem(keyOf(stadiumId), JSON.stringify({ format: FORMAT, ...draft }))
    else sessionStorage.removeItem(keyOf(stadiumId))
  } catch {
    // Without storage the work lasts as long as the page, which warns before it closes.
  }
}
