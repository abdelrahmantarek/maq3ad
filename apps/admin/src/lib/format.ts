import { dateToUtc } from './time'

export type Lang = 'ar' | 'en'

const locales: Record<Lang, string> = { ar: 'ar-EG', en: 'en-GB' }

const dateFormats = new Map<string, Intl.DateTimeFormat>()
const numberFormats = new Map<string, Intl.NumberFormat>()

function dateFormat(lang: Lang, timeZone: string, name: DateStyle): Intl.DateTimeFormat {
  const key = `${lang}|${timeZone}|${name}`
  let format = dateFormats.get(key)
  if (!format) {
    const style: Intl.DateTimeFormatOptions = { ...styles[name], timeZone }
    // English uses the 24-hour clock, written 09:00.
    if (lang === 'en' && style.hour) style.hour = '2-digit'
    format = new Intl.DateTimeFormat(locales[lang], style)
    dateFormats.set(key, format)
  }
  return format
}

function numberFormat(lang: Lang, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${lang}|${JSON.stringify(options)}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locales[lang], options)
    numberFormats.set(key, format)
  }
  return format
}

const styles = {
  day: { day: 'numeric' },
  dayMonth: { day: 'numeric', month: 'short' },
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  dateLong: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  dateMedium: { weekday: 'long', day: 'numeric', month: 'long' },
  month: { month: 'long', year: 'numeric' },
  weekday: { weekday: 'long' },
  weekdayShort: { weekday: 'short' },
  time: { hour: 'numeric', minute: '2-digit' },
  hour: { hour: 'numeric' },
  dateTime: { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
  dateTimeFull: { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

export type DateStyle = keyof typeof styles

/** Formats an instant in the time zone of the place it happens in, never the device's. */
export function formatInstant(instant: string | number, timeZone: string, lang: Lang, style: DateStyle): string {
  return dateFormat(lang, timeZone, style).format(typeof instant === 'number' ? instant : Date.parse(instant))
}

/** Formats a calendar date (`YYYY-MM-DD`), which has no time zone. */
export function formatDay(date: string, lang: Lang, style: DateStyle): string {
  return dateFormat(lang, 'UTC', style).format(dateToUtc(date))
}

const currency: Intl.NumberFormatOptions = { style: 'currency', currency: 'SAR' }
const compact: Intl.NumberFormatOptions = { notation: 'compact', maximumFractionDigits: 1 }

/** Money arrives in the smallest unit (halalas). Whole riyals drop the decimals. */
function decimals(minor: number): Intl.NumberFormatOptions {
  const digits = minor % 100 === 0 ? 0 : 2
  return { minimumFractionDigits: digits, maximumFractionDigits: digits }
}

/** An amount with its currency in letters, where the sign cannot be drawn: labels, options and axes. */
export function formatMoney(minor: number, lang: Lang): string {
  return numberFormat(lang, { ...currency, ...decimals(minor) }).format(minor / 100)
}

/** The number of an amount alone, for beside the sign. */
export function formatAmount(minor: number, lang: Lang): string {
  return numberFormat(lang, decimals(minor)).format(minor / 100)
}

/** 12.9K-style money for axis ticks. */
export function formatMoneyCompact(minor: number, lang: Lang): string {
  return numberFormat(lang, { ...currency, ...compact }).format(minor / 100)
}

export function formatNumber(value: number, lang: Lang): string {
  return numberFormat(lang, {}).format(value)
}

export function formatCompact(value: number, lang: Lang): string {
  return numberFormat(lang, compact).format(value)
}

export function formatPercent(percent: number, lang: Lang): string {
  return numberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(percent / 100)
}

/** `m:ss` until a deadline; never negative. */
export function formatCountdown(milliseconds: number, lang: Lang): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000))
  const two = numberFormat(lang, { minimumIntegerDigits: 2 })
  return `${formatNumber(Math.floor(seconds / 60), lang)}:${two.format(seconds % 60)}`
}

/** Replaces `{name}` placeholders. */
export function fill(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in params ? String(params[key]) : whole))
}

/** The forms a counted noun needs; Arabic uses all of them, English only `one` and `other`. */
export type PluralForms = { zero?: string; one: string; two?: string; few?: string; many?: string; other: string }

const pluralRules: Record<Lang, Intl.PluralRules> = {
  ar: new Intl.PluralRules('ar-EG'),
  en: new Intl.PluralRules('en-GB'),
}

/** Picks the right form and puts the formatted number where `{n}` is. */
export function formatCount(count: number, forms: PluralForms, lang: Lang): string {
  const form = (count === 0 && forms.zero) || (forms[pluralRules[lang].select(count)] ?? forms.other)
  return fill(form, { n: formatNumber(count, lang) })
}

/** Digits of any script to 0-9: an Arabic keyboard types ٤ where the server expects 4. */
export function latinDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
}

/** Somebody's name inside a sentence: its direction must not reorder what stands next to it. */
export const isolate = (name: string) => `\u2068${name}\u2069`

/** Digits inside a name such as block 108, in the script of the numbers around it. */
export function localDigits(text: string, lang: Lang): string {
  return lang === 'ar' ? text.replace(/\d/g, (d) => String.fromCharCode(0x660 + Number(d))) : text
}

/**
 * An Egyptian or international number as E.164, or null. `01xxxxxxxxx` is how people say it
 * on the phone, so it is accepted and completed.
 */
export function normalizePhone(typed: string): string | null {
  const text = latinDigits(typed).replace(/[\s\-().\u200e\u200f]/g, '')
  if (/^01\d{9}$/.test(text)) return `+2${text}`
  if (/^00\d{8,15}$/.test(text)) return `+${text.slice(2)}`
  return /^\+[1-9]\d{7,14}$/.test(text) ? text : null
}

/** An amount typed in riyals to halalas, or null when it is not an amount. */
export function parseMoney(typed: string): number | null {
  const text = latinDigits(typed).trim().replace(/٫/g, '.').replace(/[٬,\s]/g, '')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null
  return Math.round(Number(text) * 100)
}
