import { describe, expect, it } from 'vitest'
import { fill, formatAmount, formatCount, formatCountdown, formatMoney, normalizePhone, parseMoney } from './format'

describe('typed values', () => {
  it('reads amounts in both kinds of digits', () => {
    expect(parseMoney('300')).toBe(30000)
    expect(parseMoney('٣٠٠٫٥')).toBe(30050)
    expect(parseMoney('1,250.75')).toBe(125075)
  })

  it('refuses what is not an amount', () => {
    for (const text of ['', '-5', '12.345', 'abc', '1e3']) expect(parseMoney(text)).toBeNull()
  })

  it('completes local phone numbers', () => {
    expect(normalizePhone('0100 000 1234')).toBe('+201000001234')
    expect(normalizePhone('٠١٠٠٠٠٠١٢٣٤')).toBe('+201000001234')
    expect(normalizePhone('00201000001234')).toBe('+201000001234')
    expect(normalizePhone('12345')).toBeNull()
  })
})

describe('written values', () => {
  const forms = { zero: 'none', one: 'one', two: 'two', few: '{n} few', many: '{n} many', other: '{n} other' }
  it('uses every Arabic plural form', () => {
    expect([0, 1, 2, 3, 11, 100].map((n) => formatCount(n, forms, 'ar'))).toEqual(['none', 'one', 'two', '٣ few', '١١ many', '١٠٠ other'])
  })

  it('shows halalas only when there are some', () => {
    expect(formatMoney(31500, 'en')).toBe('SAR\u00a0315')
    expect(formatMoney(31500, 'ar')).toContain('٣١٥\u00a0ر.س')
    expect([formatAmount(31500, 'en'), formatAmount(120050, 'en'), formatAmount(47250, 'ar')]).toEqual(['315', '1,200.50', '٤٧٢٫٥٠'])
    expect(formatMoney(47250, 'en')).toBe('SAR\u00a0472.50')
  })

  it('counts down in whole seconds and stops at zero', () => {
    expect(formatCountdown(61_000, 'en')).toBe('1:01')
    expect(formatCountdown(-5, 'en')).toBe('0:00')
  })

  it('leaves unknown placeholders alone', () => {
    expect(fill('{a} {b}', { a: 1 })).toBe('1 {b}')
  })
})
