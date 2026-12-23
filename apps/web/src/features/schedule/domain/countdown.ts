import type { Locale } from "@/i18n/config";
import { remainingOf } from "@/lib/countdown";
import { plural, type PluralForms } from "@/lib/text";

/** Counted nouns for each unit, and the word that joins two of them. */
export type UnitWords = { days: PluralForms; hours: PluralForms; minutes: PluralForms; join: string };

/**
 * The two largest units left, for reading rather than ticking: "3 days and 4 hours",
 * "2 hours and 5 minutes", "1 minute". `null` once the moment has come.
 */
export function timeLeftText(targetMs: number, nowMs: number, words: UnitWords, locale: Locale): string | null {
  if (targetMs <= nowMs) return null;
  const { days, hours, minutes } = remainingOf(targetMs - nowMs);
  const pieces: string[] = [];
  if (days) pieces.push(plural(locale, days, words.days));
  if (hours) pieces.push(plural(locale, hours, words.hours));
  if (!days && minutes) pieces.push(plural(locale, minutes, words.minutes));
  if (pieces.length === 0) pieces.push(plural(locale, 1, words.minutes));
  return pieces.slice(0, 2).join(words.join);
}
