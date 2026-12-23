import { formatLocale, type Locale } from "@/i18n/config";
import { formatDay, formatInstant } from "@/lib/format";
import type { ScheduleItem } from "../api/types";
import { daysBetween, weekDates } from "./dates";

export type RelativeWords = { today: string; tomorrow: string; yesterday: string };

export function relativeDay(date: string, today: string, words: RelativeWords): string | null {
  const distance = daysBetween(today, date);
  if (distance === 0) return words.today;
  if (distance === 1) return words.tomorrow;
  return distance === -1 ? words.yesterday : null;
}

function dayFormat(locale: Locale, options: Intl.DateTimeFormatOptions): (date: string) => string {
  const format = new Intl.DateTimeFormat(formatLocale[locale], { ...options, timeZone: "UTC" });
  return (date) => format.format(new Date(`${date}T12:00:00Z`));
}

export type WeekdayName = { long: string; narrow: string };

/** Column headings, Saturday first. */
export function weekdayNames(locale: Locale): WeekdayName[] {
  const long = dayFormat(locale, { weekday: "long" });
  const narrow = dayFormat(locale, { weekday: "narrow" });
  return weekDates("2026-12-26").map((date) => ({ long: long(date), narrow: narrow(date) }));
}

export type DateTileParts = { weekday: string; narrow: string; day: string; month: string };

/** The pieces of a small calendar leaf. */
export function dateTile(date: string, locale: Locale): DateTileParts {
  return {
    weekday: dayFormat(locale, { weekday: "short" })(date),
    narrow: dayFormat(locale, { weekday: "narrow" })(date),
    day: dayFormat(locale, { day: "numeric" })(date),
    month: dayFormat(locale, { month: "short" })(date),
  };
}

/** "Today, Wednesday 23 December" or "Friday 22 January". The year shows when it differs. */
export function dayHeading(date: string, today: string, words: RelativeWords, locale: Locale): string {
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  const full = dayFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  })(date);
  const relative = relativeDay(date, today, words);
  return relative ? `${relative}${locale === "ar" ? "،" : ","} ${full}` : full;
}

export function monthTitle(date: string, locale: Locale): string {
  return formatDay(date, locale, "monthYear");
}

/** "19 – 25 December 2026", as the language writes ranges. */
export function weekTitle(date: string, locale: Locale): string {
  const days = weekDates(date);
  const format = new Intl.DateTimeFormat(formatLocale[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return format.formatRange(new Date(`${days[0]}T12:00:00Z`), new Date(`${days[6]}T12:00:00Z`));
}

export function startTime(item: Pick<ScheduleItem, "startsAt" | "timeZone">, locale: Locale): string {
  return formatInstant(item.startsAt, item.timeZone, locale, "time");
}

export function endTime(item: Pick<ScheduleItem, "endsAt" | "timeZone">, locale: Locale): string {
  return formatInstant(item.endsAt, item.timeZone, locale, "time");
}
