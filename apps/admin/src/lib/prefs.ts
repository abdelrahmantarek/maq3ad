import { createContext, useContext, useEffect, useMemo } from 'react'
import type { Dictionary } from '../i18n'
import type { Localized } from './contract'
import * as format from './format'
import type { DateStyle, Lang, PluralForms } from './format'
import { DAY_MINUTES, MINUTE, monthOf } from './time'

export type Theme = 'light' | 'dark'

export type Prefs = {
  lang: Lang
  setLang: (lang: Lang) => void
  theme: Theme
  setTheme: (theme: Theme) => void
  t: Dictionary
}

export const PrefsContext = createContext<Prefs | null>(null)

export function usePrefs(): Prefs {
  const prefs = useContext(PrefsContext)
  if (!prefs) throw new Error('usePrefs needs PrefsProvider')
  return prefs
}

/** Text and formatting in the current language; the only way components print either. */
export function useText() {
  const { lang, t } = usePrefs()
  return useMemo(
    () => ({
      lang,
      t,
      of: (text: Localized) => text[lang],
      fill: format.fill,
      /** Joins short facts into one line with the comma of the language. */
      join: (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(lang === 'ar' ? '، ' : ', '),
      money: (minor: number) => format.formatMoney(minor, lang),
      amount: (minor: number) => format.formatAmount(minor, lang),
      amountCompact: (minor: number) => format.formatCompact(minor / 100, lang),
      moneyCompact: (minor: number) => format.formatMoneyCompact(minor, lang),
      number: (value: number) => format.formatNumber(value, lang),
      digits: (text: string) => format.localDigits(text, lang),
      compact: (value: number) => format.formatCompact(value, lang),
      percent: (value: number) => format.formatPercent(value, lang),
      count: (value: number, forms: PluralForms) => format.formatCount(value, forms, lang),
      countdown: (ms: number) => format.formatCountdown(ms, lang),
      day: (date: string, style: DateStyle) => format.formatDay(date, lang, style),
      /** `19 – 25 December`: the month is said once when it is the same. */
      days: (from: string, to: string) =>
        `${format.formatDay(from, lang, monthOf(from) === monthOf(to) ? 'day' : 'dayMonth')} – ${format.formatDay(to, lang, 'dayMonth')}`,
      instant: (at: string | number, zone: string, style: DateStyle) => format.formatInstant(at, zone, lang, style),
      /** A time of day given as minutes since midnight. */
      clock: (minutes: number, style: 'time' | 'hour' = 'time') =>
        format.formatInstant((minutes % DAY_MINUTES) * MINUTE, 'UTC', lang, style),
      range: (from: string | number, to: string | number, zone: string) =>
        `${format.formatInstant(from, zone, lang, 'time')} – ${format.formatInstant(to, zone, lang, 'time')}`,
    }),
    [lang, t],
  )
}

export type TextTools = ReturnType<typeof useText>

export function useTitle(title: string): void {
  const { t } = usePrefs()
  useEffect(() => {
    document.title = `${title} | ${t.app.name}`
  }, [title, t])
}
