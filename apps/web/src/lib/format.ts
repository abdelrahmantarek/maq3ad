import { formatLocale, type Locale } from "@/i18n/config";

const formatters = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

/** Building an Intl formatter is slow and lists need hundreds, so each one is kept. */
function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(key: string, make: () => T): T {
  const known = formatters.get(key);
  if (known) return known as T;
  const made = make();
  formatters.set(key, made);
  return made;
}

/**
 * Money arrives in the smallest unit (piastres). Whole pounds drop the decimals.
 * The Arabic symbol loses its final dot ("ج.م"), so a price can end a sentence.
 */
export function formatMoney(minor: number, currency: string, locale: Locale): string {
  const digits = minor % 100 === 0 ? 0 : 2;
  const text = cached(`money:${locale}:${currency}:${digits}`, () => {
    return new Intl.NumberFormat(formatLocale[locale], {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }).format(minor / 100);
  return locale === "ar" ? text.replace(/(\p{L}\.\p{L})\./u, "$1") : text;
}

export function formatNumber(value: number, locale: Locale): string {
  return cached(`number:${locale}`, () => new Intl.NumberFormat(formatLocale[locale])).format(value);
}

export type DateStyle =
  | "date"
  | "dateLong"
  | "time"
  | "dateTime"
  | "dateTimeLong"
  | "weekday"
  | "dayMonth"
  | "monthYear";

const dateOptions: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  date: { year: "numeric", month: "short", day: "numeric" },
  dateLong: { weekday: "long", year: "numeric", month: "long", day: "numeric" },
  time: { hour: "numeric", minute: "2-digit" },
  dateTime: { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  dateTimeLong: {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  },
  weekday: { weekday: "long" },
  dayMonth: { day: "numeric", month: "short" },
  monthYear: { month: "long", year: "numeric" },
};

/** Formats an instant in the time zone of the place it happens in, never the device's. */
export function formatInstant(iso: string, timeZone: string, locale: Locale, style: DateStyle): string {
  return cached(
    `date:${locale}:${style}:${timeZone}`,
    () => new Intl.DateTimeFormat(formatLocale[locale], { ...dateOptions[style], timeZone }),
  ).format(new Date(iso));
}

/** The calendar date (YYYY-MM-DD) of an instant in a given time zone. */
export function localDateOf(iso: string, timeZone: string): string {
  const parts = cached(
    `day:${timeZone}`,
    () => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }),
  ).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Formats a calendar date (YYYY-MM-DD) that has no time and belongs to no zone. */
export function formatDay(date: string, locale: Locale, style: DateStyle = "dateLong"): string {
  return formatInstant(`${date}T12:00:00Z`, "UTC", locale, style);
}

/** "DE" → "ألمانيا" / "Germany". */
export function countryName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames(formatLocale[locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
