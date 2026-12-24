import { describe, expect, it } from 'vitest'
import type { OpeningHours } from '../features/pitches/api/types'
import { toInstant } from '../lib/time'
import { maskEmail, maskPhone, percentOf, phoneMatches, priceOf, startProblem } from './rules'

const zone = 'Africa/Cairo'
const hours: OpeningHours[] = Array.from({ length: 7 }, (_, weekday) => ({ weekday, opens: '16:00', closes: '02:00' }))
const at = (date: string, hour: number, minute = 0) => toInstant(date, hour * 60 + minute, zone)
const now = at('2026-12-23', 12)

describe('what the mock server refuses', () => {
  it('accepts a slot after midnight of an evening that is still open', () => {
    expect(startProblem(at('2026-12-24', 1), 1, hours, zone, now)).toBeNull()
    expect(startProblem(at('2026-12-24', 1), 2, hours, zone, now)).toBe('outside_opening_hours')
  })

  it('names the reason of every other refusal', () => {
    expect(startProblem(at('2026-12-23', 11), 1, hours, zone, now)).toBe('slot_in_past')
    expect(startProblem(at('2026-12-23', 14), 1, hours, zone, now)).toBe('outside_opening_hours')
    expect(startProblem(at('2026-12-23', 17, 30), 1, hours, zone, now)).toBe('invalid_slot_start')
    expect(startProblem(at('2026-12-23', 17), 5, hours, zone, now)).toBe('too_many_slots')
    expect(startProblem(at('2027-01-07', 17), 1, hours, zone, now)).toBe('too_far_ahead')
  })

  it('rounds the fee to the nearest halala', () => {
    expect(priceOf(30000)).toEqual({ priceMinor: 30000, feeMinor: 1500, totalMinor: 31500 })
    expect(priceOf(30010).feeMinor).toBe(1501)
  })

  it('never shows more than it should', () => {
    expect(maskPhone('+201000001234')).not.toContain('0100')
    expect(maskPhone('+201000001234')).toContain('1234')
    expect(maskEmail('nadia@example.com')).toBe('n•••@example.com')
    expect(percentOf(5, 0)).toBe(0)
  })

  it('finds a phone number whole or by its last four digits, and by nothing else', () => {
    const phone = '+201000004821'
    for (const typed of ['01000004821', '0100 000 4821', '+201000004821', '٠١٠٠٠٠٠٤٨٢١', '4821', ' ٤٨٢١ ']) {
      expect(phoneMatches(phone, typed), typed).toBe(true)
    }
    for (const typed of ['', '482', '0482', '04821', '0000', '010000', '1000004821', '4822', 'x4821']) {
      expect(phoneMatches(phone, typed), typed).toBe(false)
    }
    for (const typed of ['0500004821', '٠٥٠ ٠٠٠ ٤٨٢١', '+966 50 000 4821']) expect(phoneMatches('+966500004821', typed), typed).toBe(true)
    expect(phoneMatches(null, '4821')).toBe(false)
  })
})
