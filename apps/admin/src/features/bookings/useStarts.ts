import { useNow } from '../../lib/clock'
import { useQuery } from '../../lib/useQuery'
import { loadCalendar } from '../calendar/load'
import { buildBoard, freeStarts, type BoardColumn } from '../calendar/model'
import type { PanelBookingEvent } from './api'

/** The free times of one pitch on one day, from the same calendar the board shows. */
export function useStarts(pitchId: string, date: string) {
  const now = useNow(30_000)
  const query = useQuery(pitchId && date ? `${pitchId}|${date}` : null, (signal) =>
    loadCalendar({ from: date, days: 1, pitchId }, undefined, signal),
  )
  const data = query.data?.data
  const column: BoardColumn | null = data ? (buildBoard(data, [date], now, pitchId).columns[0] ?? null) : null
  return {
    zone: data?.timeZone ?? null,
    column,
    error: query.error,
    loading: query.loading,
    reload: query.reload,
    starts: (slots: number, except?: PanelBookingEvent) => (column ? freeStarts(column, slots, except) : []),
  }
}
