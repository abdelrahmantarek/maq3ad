import { describe, expect, it } from 'vitest'
import { DAY_MINUTES } from '../../lib/time'
import type { PanelPitch } from './api/types'
import { changesOf, draftOf, fieldsOf, problemsOf, type PitchDraft } from './draft'

const price = (priceMinor: number) => ({ priceMinor, feeMinor: 0, totalMinor: priceMinor })

const pitch: PanelPitch = {
  id: 'p',
  slug: 'nakheel-5',
  name: { ar: 'ملاعب النخيل', en: 'Nakheel Pitches' },
  description: { ar: 'ملعب خماسي', en: 'Five-a-side pitch' },
  facility: {
    id: 'f', slug: 'nakheel-park', name: { ar: '', en: '' }, area: { id: 'a', slug: 'nakheel', name: { ar: '', en: '' }, city: { ar: '', en: '' } },
    address: { ar: '', en: '' }, timeZone: 'Asia/Riyadh', amenities: [],
  },
  sport: 'football5',
  surface: 'turf',
  indoor: false,
  players: 10,
  offPeak: price(30_050),
  peak: price(45_000),
  fromTotalMinor: 30_050,
  feeRatePercent: 5,
  currency: 'SAR',
  active: true,
  // Not in the order of the week, and one evening ends after midnight.
  openingHours: [{ weekday: 5, opens: '10:00', closes: '02:00' }, { weekday: 1, opens: '08:00', closes: '24:00' }],
  peakRules: [{ weekdays: [5], from: '17:00', to: '24:00' }],
  slotMinutes: 60,
  maxSlots: 4,
  bookAheadDays: 14,
  version: 3,
}

const typed: PitchDraft = {
  ...draftOf(),
  name: { ar: ' بادل النخيل ', en: 'Nakheel Padel' },
  description: { ar: 'سطر\nسطر', en: 'Two\nlines' },
  sport: 'padel',
  surface: 'turf',
  players: '٤',
  price: '٣٢٠٫٥',
}

describe('a new pitch', () => {
  it('says what is missing, by the names the server uses', () => {
    expect(problemsOf(draftOf(), true)).toEqual({
      'name.ar': 'required',
      'name.en': 'required',
      'description.ar': 'required',
      'description.en': 'required',
      sport: 'required',
      surface: 'required',
      players: 'players',
      priceMinor: 'money',
    })
  })

  it('is sent trimmed, in halalas and with one price when it has no peak times', () => {
    expect(problemsOf(typed, true)).toEqual({})
    expect(fieldsOf(typed)).toMatchObject({
      name: { ar: 'بادل النخيل', en: 'Nakheel Padel' },
      description: { ar: 'سطر\nسطر', en: 'Two\nlines' },
      players: 4,
      priceMinor: 32_050,
      peakPriceMinor: 32_050,
      peakRules: [],
      slotMinutes: 60,
    })
    expect(fieldsOf(typed).openingHours).toHaveLength(7)
    expect(fieldsOf(typed).openingHours[0]).toEqual({ weekday: 0, opens: '08:00', closes: '24:00' })
  })

  it('needs a peak price once it has a peak time', () => {
    const rules = [{ weekdays: [5], from: '17:00', to: '24:00' }]
    expect(problemsOf({ ...typed, rules }, true)).toEqual({ peakPriceMinor: 'money' })
    expect(problemsOf({ ...typed, rules, peakPrice: '400' }, true)).toEqual({})
    expect(problemsOf({ ...typed, rules: [{ ...rules[0], weekdays: [] }], peakPrice: '400' }, true)).toEqual({ peakRules: 'rule' })
    expect(problemsOf({ ...typed, rules: [{ ...rules[0], to: '17:00' }], peakPrice: '400' }, true)).toEqual({ peakRules: 'rule' })
  })

  it('keeps to the limits of the server', () => {
    for (const players of ['1', '51', '4.5', '-4', 'four', '']) expect(problemsOf({ ...typed, players }, true)).toEqual({ players: 'players' })
    for (const players of ['2', '50', ' 10 ']) expect(problemsOf({ ...typed, players }, true)).toEqual({})
    expect(problemsOf({ ...typed, price: '100000' }, true)).toEqual({})
    expect(problemsOf({ ...typed, price: '100000.01' }, true)).toEqual({ priceMinor: 'tooMuch' })
    expect(problemsOf({ ...typed, price: '0' }, true)).toEqual({ priceMinor: 'money' })
  })

  it('opens on some day, and no evening runs into the next morning', () => {
    const closed = Array.from({ length: 7 }, () => null)
    expect(problemsOf({ ...typed, days: closed }, true)).toEqual({ openingHours: 'noDays' })
    // An existing pitch may be closed all week.
    expect(problemsOf({ ...typed, days: closed }, false)).toEqual({})
    const late = { opens: 8 * 60, closes: DAY_MINUTES + 9 * 60 }
    expect(problemsOf({ ...typed, days: [late, ...typed.days.slice(1)] }, true)).toEqual({ openingHours: 'overlap' })
    expect(problemsOf({ ...typed, days: [...typed.days.slice(0, 6), late] }, true)).toEqual({ openingHours: 'overlap' })
    expect(problemsOf({ ...typed, days: [{ ...late, closes: DAY_MINUTES + 8 * 60 }, ...typed.days.slice(1)] }, true)).toEqual({})
  })
})

describe('a pitch that is changed', () => {
  it('sends nothing when nothing is different', () => {
    expect(problemsOf(draftOf(pitch), false)).toEqual({})
    expect(changesOf(pitch, fieldsOf(draftOf(pitch)), true)).toBeNull()
  })

  it('sends only what is different, with the version it was opened at', () => {
    const draft = { ...draftOf(pitch), name: { ...pitch.name, en: 'Nakheel Padel ' }, price: '310', indoor: true }
    expect(changesOf(pitch, fieldsOf(draft), false)).toEqual({
      name: { ar: 'ملاعب النخيل', en: 'Nakheel Padel' },
      priceMinor: 31_000,
      indoor: true,
      active: false,
      version: 3,
    })
  })
})
