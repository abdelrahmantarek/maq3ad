import { planStadium } from '@maq3ad/seatmap/design'
import { useEffect, useMemo, useReducer, useState } from 'react'
import type { PanelStadiumDetail } from './api'
import { builder, builderOf, newBuilder, reachable, tally, usesOf, type BuilderState } from './builder'
import { firstCategories } from './categories'
import { readDraft, writeDraft } from './draft'

/** The builder with everything that follows from its state, and the draft that outlives the page. */
export function useBuilder(stadium: PanelStadiumDetail | undefined) {
  const id = stadium?.id ?? null
  const current = stadium?.layoutVersion ?? null
  const start = useMemo(() => (stadium ? builderOf(stadium) : newBuilder(firstCategories())), [stadium])
  const [found] = useState(() => readDraft(id))
  const [state, dispatch] = useReducer(builder, found?.state ?? start)
  /** The layout this work started from; another one may have been saved since. */
  const [base, setBase] = useState(found ? found.base : current)
  const [restored, setRestored] = useState(found !== null)

  const plan = useMemo(() => planStadium(state.design), [state.design])
  const { categories, use, touched } = state
  // Not on all of the state: a letter in the name of the stadium must not build its picture again.
  const uses = useMemo(() => usesOf({ categories, use, touched }, plan), [categories, use, touched, plan])
  const sums = useMemo(() => tally(plan, uses), [plan, uses])
  const open = useMemo(() => reachable(state, plan, sums), [state, plan, sums])
  const changed = useMemo(() => {
    // The name of a stadium that exists is changed on its own page and is no part of this work.
    const work = (s: BuilderState) => JSON.stringify(stadium ? { ...s, name: null, city: null } : s)
    return work(state) !== work(start)
  }, [state, start, stadium])

  useEffect(() => writeDraft(id, changed ? { base, state } : null), [id, base, state, changed])

  useEffect(() => {
    if (!changed) return
    // The draft survives a reload but not the tab.
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [changed])

  return {
    state,
    dispatch,
    plan,
    uses,
    sums,
    open,
    changed,
    restored,
    replaced: base !== current,
    startOver: () => {
      dispatch({ type: 'replace', state: start })
      setBase(current)
      setRestored(false)
    },
    forget: () => writeDraft(id, null),
  }
}
