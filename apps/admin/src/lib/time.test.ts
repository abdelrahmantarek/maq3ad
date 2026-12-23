import { describe, expect, it } from 'vitest'
import { addMonths, daysBetween, isDateKey, localDate, localMinutes, monthWeeks, parseTime, shiftMonth, timeText, toInstant, weekStart } from './time'

const CAIRO = 'Africa/Cairo'
const at = (iso: string) => Date.parse(iso)

describe('wall clock of the venue', () => {
  it('reads the date and time of the venue, not of the device', () => {
    expect(localDate(at('2026-12-23T22:30:00Z'), CAIRO)).toBe('2026-12-24')
    expect(localMinutes(at('2026-12-23T22:30:00Z'), CAIRO)).toBe(30)
  })

  it('writes winter and summer times with their own offset', () => {
    expect(toInstant('2026-12-23', 20 * 60, CAIRO)).toBe(at('2026-12-23T18:00:00Z'))
    expect(toInstant('2026-07-01', 20 * 60, CAIRO)).toBe(at('2026-07-01T17:00:00Z'))
  })

  it('goes past midnight into the next date', () => {
    expect(toInstant('2026-12-23', 25 * 60, CAIRO)).toBe(at('2026-12-23T23:00:00Z'))
  })

  // Clocks in Cairo go forward at 00:00 on the last Friday of April and back on the last Thursday of October.
  it('moves on a time that the clocks skip in spring', () => {
    const skipped = toInstant('2026-04-24', 30, CAIRO)
    expect(localMinutes(skipped, CAIRO)).toBe(90)
    expect(toInstant('2026-04-24', 60, CAIRO)).toBe(at('2026-04-23T22:00:00Z'))
  })

  it('takes the first of an hour that happens twice in autumn', () => {
    const first = toInstant('2026-10-29', 23 * 60 + 30, CAIRO)
    expect(first).toBe(at('2026-10-29T20:30:00Z'))
    expect(localMinutes(first + 3_600_000, CAIRO)).toBe(23 * 60 + 30)
  })
})

describe('calendar arithmetic', () => {
  it('starts the week on Saturday', () => {
    expect(weekStart('2026-12-23')).toBe('2026-12-19')
    expect(weekStart('2026-12-19')).toBe('2026-12-19')
    expect(weekStart('2026-12-18')).toBe('2026-12-12')
  })

  it('fills whole weeks around a month', () => {
    const weeks = monthWeeks('2027-02')
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    expect(weeks[0][0]).toBe(weekStart('2027-02-01'))
    expect(weeks.flat()).toContain('2027-02-28')
  })

  it('moves by months across years and into shorter months', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('knows a real date from something typed into the address', () => {
    expect(isDateKey('2026-12-23')).toBe(true)
    expect(isDateKey('2026-02-30')).toBe(false)
    expect(isDateKey('<script>')).toBe(false)
    expect(isDateKey(null)).toBe(false)
  })

  it('writes the end of the day as 24:00 only when asked', () => {
    expect(timeText(1440, true)).toBe('24:00')
    expect(timeText(1440)).toBe('00:00')
    expect(parseTime('24:00')).toBe(1440)
  })
})
