import { formatLocale, type Locale } from "@/i18n/config";

export type CountdownParts = { days: number; hours: number; minutes: number; seconds: number; done: boolean };

/** Whole units left until an instant, never negative. */
export function countdownParts(targetMs: number, nowMs: number): CountdownParts {
  const left = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  return {
    days: Math.floor(left / 86_400),
    hours: Math.floor((left % 86_400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
    done: left === 0,
  };
}

/** Counted nouns by CLDR category; Arabic needs all of them, English `one` and `other`. */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** Fills `{n}` with the localized number in the form the language asks for. */
export function countText(count: number, forms: PluralForms, locale: Locale): string {
  const tag = formatLocale[locale];
  const form = forms[new Intl.PluralRules(tag).select(count)] ?? forms.other;
  return form.replace("{n}", new Intl.NumberFormat(tag).format(count));
}

export type UnitForms = { days: PluralForms; hours: PluralForms; minutes: PluralForms };

/**
 * The two largest units left, for reading rather than ticking: "3 days and 4 hours",
 * "2 hours and 5 minutes", "1 minute". `null` once the moment has come.
 */
export function timeLeftText(
  targetMs: number,
  nowMs: number,
  words: { units: UnitForms; join: string },
  locale: Locale,
): string | null {
  const parts = countdownParts(targetMs, nowMs);
  if (parts.done) return null;
  const pieces: string[] = [];
  if (parts.days) pieces.push(countText(parts.days, words.units.days, locale));
  if (parts.hours) pieces.push(countText(parts.hours, words.units.hours, locale));
  if (!parts.days && parts.minutes) pieces.push(countText(parts.minutes, words.units.minutes, locale));
  if (pieces.length === 0) pieces.push(countText(1, words.units.minutes, locale));
  return pieces.slice(0, 2).join(words.join);
}
