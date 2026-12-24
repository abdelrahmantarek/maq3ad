import { addDays, DAY_MINUTES, daysBetween, localDate, localMinutes, toInstant } from '../../lib/time'
import type { PanelBookingEvent } from '../bookings/api'
import { spanOf } from '../pitches/hours'
import type { CalendarResource, PanelBlock, PanelCalendar } from './api'

/**
 * Where everything goes on the board. A column is one pitch on one date; positions are
 * minutes of the wall clock since that date's midnight, so an evening that runs to 02:00
 * stays in its own column (1440 to 1560) and hour labels stay true on days the clocks change.
 */
export type Span = { start: number; end: number }

export type Column = { key: string; date: string; resource: CalendarResource; hours: Span | null }

export type Placed = Span & { lane: number; lanes: number } & (
    | { kind: 'booking'; id: string; booking: PanelBookingEvent }
    | { kind: 'block'; id: string; block: PanelBlock }
  )

export type Slot = { start: number; at: number; state: 'free' | 'taken' | 'past' }

export type BoardColumn = Column & { items: Placed[]; slots: Slot[]; bookings: number }

export type Board = {
  axis: Span
  columns: BoardColumn[]
  /** Bookings after midnight that belong to the evening before the first day shown. */
  night: PanelBookingEvent[]
}

export const columnKey = (pitchId: string, date: string) => `${pitchId}|${date}`

export const isLive = (b: PanelBookingEvent) => b.status !== 'cancelled' && b.status !== 'expired'

export const isMovable = (b: PanelBookingEvent, now: number) => b.status === 'confirmed' && Date.parse(b.startsAt) > now

export const crossesMidnight = (r: CalendarResource) =>
  r.hours.some((h) => h.opens !== null && h.closes !== null && spanOf({ opens: h.opens, closes: h.closes }).closes > DAY_MINUTES)

export function minuteOn(date: string, instant: number, timeZone: string): number {
  return daysBetween(date, localDate(instant, timeZone)) * DAY_MINUTES + localMinutes(instant, timeZone)
}

function hoursOn(resource: CalendarResource, date: string): Span | null {
  const day = resource.hours.find((h) => h.date === date)
  if (!day?.opens || !day.closes) return null
  const { opens, closes } = spanOf({ opens: day.opens, closes: day.closes })
  return { start: opens, end: closes }
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end

/** Things at the same time share the width: each group of overlapping items gets its own lanes. */
function spread(items: Placed[]): Placed[] {
  items.sort((a, b) => a.start - b.start || b.end - a.end)
  let group: Placed[] = []
  let groupEnd = -Infinity
  const close = () => {
    const lanes = Math.max(0, ...group.map((i) => i.lane)) + 1
    for (const item of group) item.lanes = lanes
  }
  for (const item of items) {
    if (item.start >= groupEnd) {
      close()
      group = []
      groupEnd = -Infinity
    }
    const taken = new Set(group.filter((other) => overlaps(other, item)).map((other) => other.lane))
    while (taken.has(item.lane)) item.lane++
    group.push(item)
    groupEnd = Math.max(groupEnd, item.end)
  }
  close()
  return items
}

function slotsOf(column: Column, items: Placed[], timeZone: string, now: number): Slot[] {
  const { hours, resource } = column
  if (!hours) return []
  const slots: Slot[] = []
  for (let start = hours.start; start + resource.slotMinutes <= hours.end; start += resource.slotMinutes) {
    const at = toInstant(column.date, start, timeZone)
    // An hour the clocks skip does not exist.
    if (minuteOn(column.date, at, timeZone) !== start) continue
    const span = { start, end: start + resource.slotMinutes }
    const busy = items.some((i) => (i.kind === 'block' || isLive(i.booking)) && overlaps(i, span))
    slots.push({ start, at, state: at <= now ? 'past' : busy ? 'taken' : 'free' })
  }
  return slots
}

export function buildBoard(data: PanelCalendar, dates: string[], now: number, pitchId?: string | null): Board {
  const zone = data.timeZone
  const night: PanelBookingEvent[] = []
  const columns: BoardColumn[] = dates.flatMap((date) =>
    data.resources
      .filter((r) => !pitchId || r.pitchId === pitchId)
      .map((resource) => ({
        key: columnKey(resource.pitchId, date),
        date,
        resource,
        hours: hoursOn(resource, date),
        items: [],
        slots: [],
        bookings: 0,
      })),
  )
  const byKey = new Map(columns.map((c) => [c.key, c]))

  for (const booking of data.events) {
    const start = Date.parse(booking.startsAt)
    const date = localDate(start, zone)
    const own = byKey.get(columnKey(booking.pitchId, date))
    const evening = byKey.get(columnKey(booking.pitchId, addDays(date, -1)))
    const minute = localMinutes(start, zone)
    const late = evening?.hours && minute + DAY_MINUTES < evening.hours.end
    const column = late ? evening : own
    if (!column) continue
    if (!late && minute < 6 * 60 && minute < (column.hours?.start ?? 0) && crossesMidnight(column.resource)) {
      if (isLive(booking)) night.push(booking)
      continue
    }
    const from = minuteOn(column.date, start, zone)
    const to = minuteOn(column.date, Date.parse(booking.endsAt), zone)
    // When the clocks go back an hour repeats; the card still gets its length.
    const end = to > from ? to : from + (Date.parse(booking.endsAt) - start) / 60_000
    column.items.push({ kind: 'booking', id: booking.id, booking, start: from, end, lane: 0, lanes: 1 })
    if (isLive(booking)) column.bookings++
  }

  for (const block of data.blocks) {
    for (const column of columns) {
      if (column.resource.pitchId !== block.pitchId) continue
      const limits = column.hours ?? { start: 0, end: DAY_MINUTES }
      const start = Math.max(limits.start, minuteOn(column.date, Date.parse(block.startsAt), zone))
      const end = Math.min(limits.end, minuteOn(column.date, Date.parse(block.endsAt), zone))
      if (start < end) column.items.push({ kind: 'block', id: block.id, block, start, end, lane: 0, lanes: 1 })
    }
  }

  for (const column of columns) {
    spread(column.items)
    column.slots = slotsOf(column, column.items, zone, now)
  }

  const spans = columns.flatMap((c) => [...(c.hours ? [c.hours] : []), ...c.items])
  const axis =
    spans.length === 0
      ? { start: 8 * 60, end: DAY_MINUTES }
      : {
          start: Math.floor(Math.min(...spans.map((s) => s.start)) / 60) * 60,
          end: Math.ceil(Math.max(...spans.map((s) => s.end)) / 60) * 60,
        }
  return { axis, columns, night }
}

export type DropProblem = 'unavailable' | 'closed' | 'past' | 'inactive' | 'sport'
export type Target = { column: string; pitchId: string; date: string; start: number; at: number }

/** The slot under the pointer, whether or not the booking may go there. */
export function targetAt(column: BoardColumn, minute: number, timeZone: string): Target {
  const step = column.resource.slotMinutes
  const base = column.hours?.start ?? 0
  const start = base + Math.round((minute - base) / step) * step
  return { column: column.key, pitchId: column.resource.pitchId, date: column.date, start, at: toInstant(column.date, start, timeZone) }
}

/** What the person dragging should know before letting go. The server decides in the end. */
export function dropProblem(column: BoardColumn, start: number, booking: PanelBookingEvent, from?: CalendarResource): DropProblem | null {
  if (from && (from.sport !== column.resource.sport || from.slotMinutes !== column.resource.slotMinutes)) return 'sport'
  const span = { start, end: start + booking.slots * column.resource.slotMinutes }
  if (!column.resource.active) return 'inactive'
  if (!column.hours || span.start < column.hours.start || span.end > column.hours.end) return 'closed'
  if (column.items.some((i) => i.id !== booking.id && (i.kind === 'block' || isLive(i.booking)) && overlaps(i, span))) {
    return 'unavailable'
  }
  const slot = column.slots.find((s) => s.start === start)
  if (!slot) return 'closed'
  return slot.state === 'past' ? 'past' : null
}

/** Starts at which a booking of some length fits, for the forms that do the same without dragging. */
export function freeStarts(column: BoardColumn, slots: number, except?: PanelBookingEvent): Slot[] {
  if (!column.resource.active || !column.hours) return []
  const step = column.resource.slotMinutes
  return column.slots.filter((slot) => {
    if (slot.state === 'past') return false
    const span = { start: slot.start, end: slot.start + slots * step }
    if (column.hours && span.end > column.hours.end) return false
    return !column.items.some((i) => i.id !== except?.id && (i.kind === 'block' || isLive(i.booking)) && overlaps(i, span))
  })
}
