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

/** Money arrives in the smallest unit (halalas). Whole riyals drop the decimals. */
const decimalsOf = (minor: number) => (minor % 100 === 0 ? 0 : 2);

/** The figure alone, for <Price>, which draws the currency's sign next to it. */
export function formatAmount(minor: number, locale: Locale): string {
  const digits = decimalsOf(minor);
  return cached(`amount:${locale}:${digits}`, () => {
    return new Intl.NumberFormat(formatLocale[locale], { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }).format(minor / 100);
}

/**
 * An amount as plain text, for places that take no elements: labels, titles, options and
 * metadata. Everywhere else a visitor sees <Price>. The Arabic symbol loses its final dot
 * ("ر.س"), so a price can end a sentence.
 */
export function formatMoney(minor: number, currency: string, locale: Locale): string {
  const digits = decimalsOf(minor);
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

/** `places` fills up with zeros, for the two figures of a scoreboard: 02. */
export function formatNumber(value: number, locale: Locale, places = 1): string {
  return cached(
    `number:${locale}:${places}`,
    () => new Intl.NumberFormat(formatLocale[locale], { minimumIntegerDigits: places }),
  ).format(value);
}

/** Text from the server, such as "الجولة ٣", with its number written like the ones the site formats. */
export function siteDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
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
