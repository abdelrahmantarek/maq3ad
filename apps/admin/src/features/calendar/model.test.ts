import { describe, expect, it } from 'vitest'
import { toInstant } from '../../lib/time'
import type { PanelBookingEvent, PitchBookingStatus } from '../bookings/api/types'
import type { CalendarResource, PanelBlock, PanelCalendar } from './api/types'
import { buildBoard, dropProblem, freeStarts, targetAt } from './model'

const zone = 'Africa/Cairo'
const day = '2026-12-23'
const next = '2026-12-24'
const iso = (date: string, hour: number) => new Date(toInstant(date, hour * 60, zone)).toISOString()

function booking(id: string, date: string, hour: number, slots = 1, status: PitchBookingStatus = 'confirmed', pitchId = 'p'): PanelBookingEvent {
  return {
    id, code: id, pitchId, status, slots,
    startsAt: iso(date, hour), endsAt: iso(date, hour + slots),
    customer: null, paid: true, source: 'online', totalMinor: 0, holdExpiresAt: null, version: 1,
  } as unknown as PanelBookingEvent
}
const resource = (opens: string | null, closes: string | null, active = true): CalendarResource => ({
  pitchId: 'p', name: { ar: '', en: '' }, facility: { ar: '', en: '' }, sport: 'padel', active, slotMinutes: 60,
  hours: [day, next].map((date) => ({ date, opens, closes })),
})
const calendar = (events: PanelBookingEvent[], r = resource('08:00', '24:00'), blocks: PanelBlock[] = []): PanelCalendar => ({
  timeZone: zone, from: day, days: 1, serverTime: iso(day, 12), resources: [r], events, blocks,
})
const now = Date.parse(iso(day, 12))
const board = (data: PanelCalendar) => buildBoard(data, [day], now)

describe('the calendar board', () => {
  it('places a booking by the venue clock', () => {
    const [column] = board(calendar([booking('a', day, 18, 2)])).columns
    expect(column.items[0]).toMatchObject({ start: 18 * 60, end: 20 * 60, lane: 0, lanes: 1 })
    expect(column.bookings).toBe(1)
  })

  it('gives overlapping cards lanes and leaves the others whole', () => {
    const [column] = board(calendar([booking('a', day, 18, 2), booking('b', day, 19, 1, 'cancelled'), booking('c', day, 21)])).columns
    expect(column.items.map((i) => [i.id, i.lane, i.lanes])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 1]])
    expect(column.bookings).toBe(2)
  })

  it('keeps an evening that runs past midnight in one column', () => {
    const result = board(calendar([booking('late', next, 1)], resource('16:00', '02:00')))
    expect(result.columns[0].items[0]).toMatchObject({ id: 'late', start: 25 * 60, end: 26 * 60 })
    expect(result.axis.end).toBe(26 * 60)
  })

  it('sets aside bookings that belong to the evening before', () => {
    const result = board(calendar([booking('early', day, 1)], resource('16:00', '02:00')))
    expect(result.night.map((b) => b.id)).toEqual(['early'])
    expect(result.columns[0].items).toEqual([])
  })

  it('marks slots as past, taken or free', () => {
    const [column] = board(calendar([booking('a', day, 18)])).columns
    const state = (hour: number) => column.slots.find((s) => s.start === hour * 60)?.state
    expect([state(9), state(12), state(13), state(18)]).toEqual(['past', 'past', 'free', 'taken'])
  })

  it('has no slots on a day off', () => {
    const [column] = board(calendar([], resource(null, null))).columns
    expect(column.hours).toBeNull()
    expect(column.slots).toEqual([])
  })
})

describe('moving a booking', () => {
  const moving = booking('a', day, 18, 2)
  const block: PanelBlock = { id: 'x', pitchId: 'p', startsAt: iso(day, 22), endsAt: iso(day, 23), reason: '', createdBy: '' }
  const [column] = board(calendar([moving, booking('b', day, 15), booking('gone', day, 13, 1, 'cancelled')], undefined, [block])).columns

  it('snaps to the nearest slot', () => {
    expect(targetAt(column, 16 * 60 + 25, zone)).toMatchObject({ start: 16 * 60, at: Date.parse(iso(day, 16)) })
    expect(targetAt(column, 16 * 60 + 35, zone).start).toBe(17 * 60)
  })

  it('says why a place is not possible', () => {
    expect(dropProblem(column, 14 * 60, moving)).toBe('unavailable')
    expect(dropProblem(column, 21 * 60, moving)).toBe('unavailable')
    expect(dropProblem(column, 23 * 60, moving)).toBe('closed')
    expect(dropProblem(column, 9 * 60, moving)).toBe('past')
    expect(dropProblem({ ...column, resource: resource('08:00', '24:00', false) }, 16 * 60, moving)).toBe('inactive')
    expect(dropProblem(column, 16 * 60, moving, { ...column.resource, sport: 'tennis' })).toBe('sport')
    expect(dropProblem(column, 16 * 60, moving, column.resource)).toBeNull()
  })

  it('allows its own old place and cancelled ones', () => {
    expect(dropProblem(column, 19 * 60, moving)).toBeNull()
    expect(dropProblem(column, 13 * 60, moving)).toBeNull()
  })

  it('offers only starts where the whole length fits', () => {
    expect(freeStarts(column, 2, moving).map((s) => s.start / 60)).toEqual([13, 16, 17, 18, 19, 20])
    expect(freeStarts(column, 1).map((s) => s.start / 60)).toEqual([13, 14, 16, 17, 20, 21, 23])
  })
})
