import type { Localized } from '../../lib/contract'
import { latinDigits, parseMoney } from '../../lib/format'
import { DAY_MINUTES, timeText } from '../../lib/time'
import type { OpeningHours, PanelPitch, PeakRule, PitchChanges, PitchFields, Sport, Surface } from './api/types'
import { overlaps, ruleProblem, spanOf } from './hours'
import { MAX_PLAYERS, MAX_PRICE_MINOR, MIN_PLAYERS } from './limits'

/** The opening hours of a day in minutes, or null when it is closed. */
export type Day = { opens: number; closes: number } | null

/** A pitch as it is being typed. What has to be chosen is empty until it is. */
export type PitchDraft = {
  name: Localized
  description: Localized
  sport: Sport | ''
  surface: Surface | ''
  indoor: boolean
  players: string
  price: string
  peakPrice: string
  slotMinutes: number
  maxSlots: number
  days: Day[]
  rules: PeakRule[]
}

/** Fields by the paths the server reports them with. */
export type PitchField =
  | 'name.ar' | 'name.en' | 'description.ar' | 'description.en' | 'sport' | 'surface' | 'players'
  | 'priceMinor' | 'peakPriceMinor' | 'openingHours' | 'peakRules'

export type Problem = 'required' | 'players' | 'money' | 'tooMuch' | 'noDays' | 'overlap' | 'rule'

/** The end of a day is written 24:00, times after it as the next day's. */
export const closingText = (minutes: number) => timeText(minutes, minutes === DAY_MINUTES)

const inRiyals = (minor: number) => String(minor / 100)
const trimmed = (text: Localized): Localized => ({ ar: text.ar.trim(), en: text.en.trim() })
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const byWeekday = (hours: OpeningHours[]) => [...hours].sort((a, b) => a.weekday - b.weekday)

export function draftOf(pitch?: PanelPitch): PitchDraft {
  if (!pitch) {
    return {
      name: { ar: '', en: '' },
      description: { ar: '', en: '' },
      sport: '',
      surface: '',
      indoor: false,
      players: '',
      price: '',
      peakPrice: '',
      slotMinutes: 60,
      maxSlots: 4,
      days: Array.from({ length: 7 }, () => ({ opens: 8 * 60, closes: DAY_MINUTES })),
      rules: [],
    }
  }
  return {
    ...pitch,
    players: String(pitch.players),
    price: inRiyals(pitch.offPeak.priceMinor),
    peakPrice: inRiyals(pitch.peak.priceMinor),
    days: Array.from({ length: 7 }, (_, weekday) => {
      const open = pitch.openingHours.find((h) => h.weekday === weekday)
      return open ? spanOf(open) : null
    }),
    rules: pitch.peakRules,
  }
}

/** Without peak times nobody pays the peak price, so it may be left empty and is then the normal one. */
const onePrice = (draft: PitchDraft) => draft.rules.length === 0 && !draft.peakPrice.trim()

function moneyProblem(typed: string): Problem | undefined {
  const minor = parseMoney(typed)
  return !minor ? 'money' : minor > MAX_PRICE_MINOR ? 'tooMuch' : undefined
}

function playersOf(typed: string): number | null {
  const text = latinDigits(typed).trim()
  const count = /^\d{1,3}$/.test(text) ? Number(text) : 0
  return count >= MIN_PLAYERS && count <= MAX_PLAYERS ? count : null
}

/** What stands between a draft and the server, by field. A pitch may be closed all week, but a new one may not. */
export function problemsOf(draft: PitchDraft, isNew: boolean): Partial<Record<PitchField, Problem>> {
  const need = (value: string): Problem | undefined => (value.trim() ? undefined : 'required')
  const all: Record<PitchField, Problem | undefined> = {
    'name.ar': need(draft.name.ar),
    'name.en': need(draft.name.en),
    'description.ar': need(draft.description.ar),
    'description.en': need(draft.description.en),
    sport: need(draft.sport),
    surface: need(draft.surface),
    players: playersOf(draft.players) === null ? 'players' : undefined,
    priceMinor: moneyProblem(draft.price),
    peakPriceMinor: onePrice(draft) ? undefined : moneyProblem(draft.peakPrice),
    openingHours: isNew && draft.days.every((day) => !day) ? 'noDays' : overlaps(draft.days) ? 'overlap' : undefined,
    peakRules: draft.rules.some(ruleProblem) ? 'rule' : undefined,
  }
  return Object.fromEntries(Object.entries(all).filter(([, problem]) => problem))
}

/** The draft as the server takes it. Call it once there are no problems left. */
export function fieldsOf(draft: PitchDraft): PitchFields {
  return {
    name: trimmed(draft.name),
    description: trimmed(draft.description),
    sport: draft.sport as Sport,
    surface: draft.surface as Surface,
    indoor: draft.indoor,
    players: playersOf(draft.players) as number,
    priceMinor: parseMoney(draft.price) as number,
    peakPriceMinor: parseMoney(onePrice(draft) ? draft.price : draft.peakPrice) as number,
    slotMinutes: draft.slotMinutes,
    maxSlots: draft.maxSlots,
    openingHours: draft.days.flatMap((day, weekday) =>
      day ? [{ weekday, opens: timeText(day.opens), closes: closingText(day.closes) }] : [],
    ),
    peakRules: draft.rules,
  }
}

/** Only what is different from the pitch as it was opened, or null when nothing is. */
export function changesOf(pitch: PanelPitch, fields: PitchFields, active: boolean): PitchChanges | null {
  const before: PitchFields & { active: boolean } = {
    ...pitch,
    priceMinor: pitch.offPeak.priceMinor,
    peakPriceMinor: pitch.peak.priceMinor,
    openingHours: byWeekday(pitch.openingHours),
  }
  const after = { ...fields, active }
  const names = Object.keys(after) as (keyof typeof after)[]
  const changed = names.filter((name) => !same(before[name], after[name]))
  if (changed.length === 0) return null
  return { ...Object.fromEntries(changed.map((name) => [name, after[name]])), version: pitch.version }
}
