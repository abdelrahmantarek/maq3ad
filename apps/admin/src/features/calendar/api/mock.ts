import { newRequestId } from '../../../lib/api/client'
import { addDays, addMonths, daysBetween, DEFAULT_ZONE, localDate } from '../../../lib/time'
import { fail, found, isoOf, mockCall, once, writeAudit } from '../../../mock/db'
import { hashOf } from '../../../mock/hash'
import { clashes, ENDED, isBlocked, pitchesOf, rangeOf, settle, SOLD, spanOfBlock, toEvent, toResource } from '../../../mock/pitchDesk'
import { overlaps, spanNote } from '../../../mock/rules'
import type { CalendarApi, PanelCalendar } from './types'

export const mock: CalendarApi = {
  calendar: (q, etag, signal) =>
    mockCall('staff', (db) => {
      settle(db)
      const pitches = pitchesOf(db, q.facilityId, q.pitchId)
      const ids = new Set(pitches.map((p) => p.id))
      const range = rangeOf(q.from, q.days, DEFAULT_ZONE)
      const data: PanelCalendar = {
        timeZone: DEFAULT_ZONE,
        from: q.from,
        days: q.days,
        serverTime: '',
        resources: pitches.map((p) => toResource(p, q.from, q.days)),
        events: db.bookings
          .all()
          .filter((b) => ids.has(b.pitchId) && overlaps(b, range) && (q.includeEnded || !ENDED.includes(b.status)))
          .sort((a, b) => a.start - b.start)
          .map(toEvent),
        blocks: db.blocks.all().filter((b) => ids.has(b.pitchId) && overlaps(spanOfBlock(b), range)),
      }
      const tag = `"${hashOf(JSON.stringify(data)).toString(16)}"`
      return tag === etag ? null : { data: { ...data, serverTime: isoOf(Date.now()) }, etag: tag }
    }, signal),

  month: (q, signal) =>
    mockCall('staff', (db) => {
      settle(db)
      const ids = new Set(pitchesOf(db, q.facilityId, q.pitchId).map((p) => p.id))
      const first = `${q.month}-01`
      const length = daysBetween(first, `${addMonths(q.month, 1)}-01`)
      const days = Array.from({ length }, (_, i) => ({ date: addDays(first, i), bookings: 0, revenueMinor: 0, blocks: 0 }))
      const byDate = new Map(days.map((d) => [d.date, d]))
      for (const b of db.bookings.all()) {
        const day = ids.has(b.pitchId) && SOLD.includes(b.status) ? byDate.get(localDate(b.start, DEFAULT_ZONE)) : undefined
        if (!day) continue
        day.bookings++
        if (b.payment?.status === 'succeeded') day.revenueMinor += b.pricing.totalMinor
      }
      for (const b of db.blocks.all()) {
        const day = ids.has(b.pitchId) ? byDate.get(localDate(Date.parse(b.startsAt), DEFAULT_ZONE)) : undefined
        if (day) day.blocks++
      }
      return { timeZone: DEFAULT_ZONE, days }
    }, signal),

  facilities: (signal) =>
    mockCall('staff', (db) => [...new Map(db.pitches.all().map((p) => [p.facility.id, p.facility])).values()], signal),

  createBlock: ({ requestId, ...input }) =>
    mockCall('staff', (db, actor) =>
      once(db, requestId, input, () => {
        settle(db)
        const pitch = found(db.pitches.get(input.pitchId))
        const span = { start: Date.parse(input.startsAt), end: Date.parse(input.endsAt) }
        if (!(span.end > span.start) || !input.reason.trim()) fail(400, 'validation_failed')
        if (span.end <= Date.now()) fail(422, 'slot_in_past')
        const taken = clashes(db, input.pitchId, span)
        if (taken.length > 0) fail(409, 'slot_unavailable', { bookings: taken.map((b) => b.code) })
        if (isBlocked(db, input.pitchId, span)) fail(409, 'slot_unavailable', { bookings: [] })
        const block = db.blocks.put({ id: newRequestId(), ...input, createdBy: actor.name })
        writeAudit(db, actor, 'pitchBlock.create', { kind: 'pitchBlock', id: block.id, code: null }, spanNote(pitch.slug, span.start, span.end, pitch.facility.timeZone))
        return block
      }),
    ),

  removeBlock: (id) =>
    mockCall('staff', (db, actor) => {
      const block = found(db.blocks.get(id))
      const pitch = found(db.pitches.get(block.pitchId))
      db.blocks.remove(id)
      writeAudit(db, actor, 'pitchBlock.delete', { kind: 'pitchBlock', id, code: null }, spanNote(pitch.slug, Date.parse(block.startsAt), Date.parse(block.endsAt), pitch.facility.timeZone))
    }),
}
