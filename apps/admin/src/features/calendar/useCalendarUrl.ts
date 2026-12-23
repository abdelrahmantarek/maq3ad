import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { serverNow } from '../../lib/clock'
import { DEFAULT_ZONE, isDateKey, localDate } from '../../lib/time'

export type CalendarView = 'day' | 'week' | 'month'

export type CalendarPlace = {
  view: CalendarView
  date: string
  facility: string | null
  pitch: string | null
  ended: boolean
  /** Id of the booking whose details are open. */
  booking: string | null
}

/** The address says what is on screen, so a view can be reloaded, bookmarked and sent to a colleague. */
export function useCalendarUrl() {
  const [params, setParams] = useSearchParams()
  const place = useMemo<CalendarPlace>(() => {
    const view = params.get('view')
    const date = params.get('date')
    return {
      view: view === 'week' || view === 'month' ? view : 'day',
      date: isDateKey(date) ? date : localDate(serverNow(), DEFAULT_ZONE),
      facility: params.get('facility'),
      pitch: params.get('pitch'),
      ended: params.get('ended') === '1',
      booking: params.get('booking'),
    }
  }, [params])

  const go = useCallback(
    (changes: Partial<CalendarPlace>, options?: { replace?: boolean }) => {
      setParams((current) => {
        const next = new URLSearchParams(current)
        for (const [name, value] of Object.entries(changes)) {
          if (value === null || value === false || (name === 'view' && value === 'day')) next.delete(name)
          else next.set(name, value === true ? '1' : String(value))
        }
        return next
      }, options)
    },
    [setParams],
  )
  return { place, go }
}
