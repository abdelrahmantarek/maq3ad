import { describe, expect, it } from 'vitest'
import { labelled, ticksFor } from '../components/charts/scale'
import { dictionaries } from '../i18n'
import type { TextTools } from '../lib/prefs'
import { formatDay, formatInstant } from '../lib/format'
import { isStrong } from './auth/password'
import { bookedBy } from './bookings/look'
import { normalizeCode } from './gate/code'
import { hoursLines } from './pitches/hoursText'

describe('codes at the gate', () => {
  it('forgives case, spaces and Arabic digits in a typed code', () => {
    expect(normalizeCode(' tk-7kq2-m9xw ')).toBe('TK-7KQ2-M9XW')
    expect(normalizeCode('TK-٧KQ٢-M٩XW')).toBe('TK-7KQ2-M9XW')
  })

  it('leaves the signed token of a QR code exactly as it was read', () => {
    expect(normalizeCode('MQT1.aBc.x-Y_z')).toBe('MQT1.aBc.x-Y_z')
  })
})

describe('who a booking is for', () => {
  const t = dictionaries.en
  it('tells a customer still choosing from one whose contact was erased', () => {
    expect(bookedBy({ status: 'held', customer: null }, t)).toBe(t.calendar.heldName)
    for (const status of ['confirmed', 'completed', 'cancelled'] as const) {
      expect(bookedBy({ status, customer: null }, t)).toBe(t.customer.anonymous)
    }
  })
})

describe('staff passwords', () => {
  it('need a letter, a number and 8 characters', () => {
    expect(isStrong('oasis-2027')).toBe(true)
    expect(isStrong('واحة-النخيل-7')).toBe(true)
    for (const text of ['short1', 'onlyletters', '1234567890']) expect(isStrong(text)).toBe(false)
  })
})

describe('chart axes', () => {
  it('end on a round number at or above the largest bar', () => {
    expect(ticksFor(59)).toEqual([0, 20, 40, 60])
    expect(ticksFor(0)).toEqual([0, 1])
    expect(ticksFor(2)).toEqual([0, 1, 2])
    expect(ticksFor(3_900_000).at(-1)).toBeGreaterThanOrEqual(3_900_000)
  })

  it('never label more days than there is room for', () => {
    const shown = Array.from({ length: 90 }, (_, i) => i).filter(labelled(90, 5))
    expect(shown.length).toBeLessThanOrEqual(5)
    expect(shown[0]).toBe(0)
  })
})

describe('opening hours in words', () => {
  const text = {
    t: dictionaries.en,
    day: (date: string, style: 'weekday') => formatDay(date, 'en', style),
    clock: (minutes: number) => formatInstant(minutes * 60_000, 'UTC', 'en', 'time'),
  } as unknown as TextTools
  const open = (weekday: number, closes = '24:00') => ({ weekday, opens: '08:00', closes })

  it('says "every day" once when all days are the same', () => {
    expect(hoursLines([0, 1, 2, 3, 4, 5, 6].map((d) => open(d)), text)).toEqual([
      { days: dictionaries.en.pitches.everyDay, time: '08:00 – 00:00' },
    ])
  })

  it('says "all day" for a day that never closes', () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: '00:00', closes: '24:00' }))
    expect(hoursLines(days, text)).toEqual([{ days: dictionaries.en.pitches.everyDay, time: dictionaries.en.pitches.allDay }])
  })

  it('groups days in the order of the week and names the day off', () => {
    const lines = hoursLines([open(6), open(0), open(1), open(2), open(3), open(4)], text)
    expect(lines).toEqual([
      { days: 'Saturday – Thursday', time: '08:00 – 00:00' },
      { days: 'Friday', time: dictionaries.en.pitches.closed },
    ])
  })
})
