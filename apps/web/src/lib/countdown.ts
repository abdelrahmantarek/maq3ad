import { formatLocale, type Locale } from "@/i18n/config";

export type Remaining = { days: number; hours: number; minutes: number; seconds: number };

/** Whole units left, rounded up to the second so a countdown never shows 0 while time remains. */
export function remainingOf(ms: number): Remaining {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** "09:59", or "1:05:09" from an hour up. Digits follow the language. */
export function formatClock(ms: number, locale: Locale): string {
  const { days, hours, minutes, seconds } = remainingOf(ms);
  const two = new Intl.NumberFormat(formatLocale[locale], { minimumIntegerDigits: 2, useGrouping: false });
  const one = new Intl.NumberFormat(formatLocale[locale], { useGrouping: false });
  const allHours = days * 24 + hours;
  const tail = `${two.format(minutes)}:${two.format(seconds)}`;
  return allHours > 0 ? `${one.format(allHours)}:${tail}` : tail;
}

export type Milestone = "fiveMinutes" | "oneMinute" | "ended";

/**
 * What a screen reader should hear when the time left goes from `before` to `after`:
 * only five minutes, one minute and the end. `null` for every other second.
 */
export function milestoneBetween(before: number, after: number): Milestone | null {
  if (before > 0 && after <= 0) return "ended";
  if (before > 60_000 && after <= 60_000) return "oneMinute";
  if (before > 300_000 && after <= 300_000) return "fiveMinutes";
  return null;
}
