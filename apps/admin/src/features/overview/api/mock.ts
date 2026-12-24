import { addDays, DEFAULT_ZONE, HOUR, localDate, localMinutes, MINUTE, weekdayOf } from '../../../lib/time'
import { mockCall } from '../../../mock/db'
import { chance } from '../../../mock/hash'
import { salesOf, titleOf } from '../../../mock/matchDesk'
import { dateOf, settle, SOLD } from '../../../mock/pitchDesk'
import { percentOf, spanOf } from '../../../mock/rules'
import { layoutOf, sellableSeats } from '../../../mock/stadiumDesk'
import type { OverviewApi } from './types'

export const mock: OverviewApi = {
  pitches: (count, signal) =>
    mockCall('staff', (db) => {
      settle(db)
      const to = localDate(Date.now(), DEFAULT_ZONE)
      const from = addDays(to, 1 - count)
      const dates = Array.from({ length: count }, (_, i) => addDays(from, i))
      const inRange = db.bookings.all().filter((b) => {
        const date = dateOf(b, DEFAULT_ZONE)
        return date >= from && date <= to
      })
      const sold = inRange.filter((b) => SOLD.includes(b.status))
      const money = (list: typeof sold) => list.reduce((n, b) => n + (b.payment?.status === 'succeeded' ? b.pricing.totalMinor : 0), 0)
      const pitches = db.pitches.all().map((p) => {
        const own = sold.filter((b) => b.pitchId === p.id)
        const open = dates.reduce((n, date) => {
          const day = p.openingHours.find((h) => h.weekday === weekdayOf(date))
          return day ? n + spanOf(day).closes - spanOf(day).opens : n
        }, 0)
        return { pitch: p, own, open, booked: own.reduce((n, b) => n + (b.end - b.start) / MINUTE, 0) }
      })
      return {
        from,
        to,
        currency: 'SAR',
        totals: {
          bookings: sold.length,
          revenueMinor: money(sold),
          cancelled: inRange.filter((b) => b.status === 'cancelled').length,
          noShow: inRange.filter((b) => b.status === 'noShow').length,
          occupancyPercent: percentOf(pitches.reduce((n, p) => n + p.booked, 0), pitches.reduce((n, p) => n + p.open, 0)),
        },
        byDay: dates.map((date) => {
          const own = sold.filter((b) => dateOf(b, DEFAULT_ZONE) === date)
          return { date, bookings: own.length, revenueMinor: money(own) }
        }),
        byPitch: pitches
          .map(({ pitch, own, open, booked }) => ({
            pitchId: pitch.id,
            name: pitch.name,
            bookings: own.length,
            revenueMinor: money(own),
            occupancyPercent: percentOf(booked, open),
          }))
          .sort((a, b) => b.revenueMinor - a.revenueMinor),
        byHour: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          bookings: sold.filter((b) => {
            const start = localMinutes(b.start, DEFAULT_ZONE) / 60
            return hour >= start && hour < start + b.slots
          }).length,
        })).filter((h) => h.hour >= 7),
      } as const
    }, signal),

  matches: (count, signal) =>
    mockCall('staff', (db) => {
      const now = Date.now()
      const to = localDate(now, DEFAULT_ZONE)
      const dates = Array.from({ length: count }, (_, i) => addDays(to, i + 1 - count))
      const live = db.matches.all().filter((m) => !m.cancelled)
      const rows = live
        .map((m) => {
          const sales = salesOf(db, m)
          return {
            matchId: m.id,
            title: titleOf(m),
            kickoffAt: new Date(m.kickoff).toISOString(),
            sold: sales.reduce((n, s) => n + s.sold, 0),
            seatCount: sellableSeats(layoutOf(db, m)),
            revenueMinor: sales.reduce((n, s) => n + s.revenueMinor, 0),
            kickoff: m.kickoff,
          }
        })
        .filter((m) => m.sold > 0 && m.kickoff > now - count * 24 * HOUR)
        .sort((a, b) => a.kickoff - b.kickoff)
      const sold = rows.reduce((n, m) => n + m.sold, 0)
      const revenue = rows.reduce((n, m) => n + m.revenueMinor, 0)
      const share = Math.min(1, count / 45)
      const weights = dates.map((d) => 0.5 + chance(`tickets:${d}`) + (weekdayOf(d) >= 4 ? 0.5 : 0))
      const whole = weights.reduce((a, b) => a + b, 0)
      const byDay = dates.map((date, i) => ({
        date,
        tickets: Math.round((sold * share * weights[i]) / whole),
        revenueMinor: Math.round((revenue * share * weights[i]) / whole / 5000) * 5000,
      }))
      return {
        upcoming: live.filter((m) => m.kickoff > now).length,
        ticketsSold: byDay.reduce((n, d) => n + d.tickets, 0),
        revenueMinor: byDay.reduce((n, d) => n + d.revenueMinor, 0),
        currency: 'SAR',
        byMatch: rows.map(({ matchId, title, kickoffAt, sold: n, seatCount, revenueMinor }) => ({
          matchId, title, kickoffAt, sold: n, seatCount, revenueMinor,
        })),
        byDay,
      } as const
    }, signal),
}
