import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbort } from '../../lib/api'
import { serverNow, syncClock } from '../../lib/clock'
import type { CalendarQuery, PanelCalendar } from './api'
import { loadCalendar, type Snapshot } from './load'

const POLL = 15_000

export type LiveCalendar = {
  /** The calendar of the query, once there is one. */
  data: PanelCalendar | null
  /** What to draw the frame from while another day loads, so the page does not jump. */
  frame: PanelCalendar | null
  error: unknown
  checkedAt: number | null
  refresh: () => void
}

/**
 * Keeps a calendar up to date while it is on screen: asks every 15 seconds with the ETag, at
 * once after our own writes and when the tab comes back. Days already seen show immediately.
 */
export function useCalendar(query: CalendarQuery | null): LiveCalendar {
  const key = query ? JSON.stringify(query) : null
  const cache = useRef(new Map<string, Snapshot>())
  const [shown, setShown] = useState<{ key: string; data: PanelCalendar; checkedAt: number } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const refreshNow = useRef<() => void>(() => {})

  useEffect(() => {
    if (!key) return
    const wanted = JSON.parse(key) as CalendarQuery
    let controller: AbortController | null = null
    let timer = 0

    const cached = cache.current.get(key)
    if (cached) setShown({ key, data: cached.data, checkedAt: serverNow() })
    setError(null)

    const run = async () => {
      window.clearTimeout(timer)
      controller?.abort()
      const mine = new AbortController()
      controller = mine
      try {
        const snapshot = await loadCalendar(wanted, cache.current.get(key), mine.signal)
        if (mine.signal.aborted) return
        if (snapshot !== cache.current.get(key)) syncClock(snapshot.data.serverTime)
        cache.current.set(key, snapshot)
        setShown({ key, data: snapshot.data, checkedAt: serverNow() })
        setError(null)
      } catch (failure) {
        if (mine.signal.aborted || isAbort(failure)) return
        setError(failure)
      }
      timer = window.setTimeout(tick, POLL)
    }
    const tick = () => {
      // Nobody looks at a hidden tab; it catches up when it is shown again.
      if (!document.hidden) void run()
    }
    refreshNow.current = () => void run()
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('online', tick)
    void run()
    return () => {
      controller?.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('online', tick)
    }
  }, [key])

  const refresh = useCallback(() => refreshNow.current(), [])
  const current = shown?.key === key ? shown : null
  return { data: current?.data ?? null, frame: shown?.data ?? null, error, checkedAt: current?.checkedAt ?? null, refresh }
}
