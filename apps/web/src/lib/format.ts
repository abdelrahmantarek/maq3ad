import { formatLocale, type Locale } from "@/i18n/config";

/** Money arrives in the smallest unit (piastres). Whole pounds drop the decimals. */
export function formatMoney(minor: number, currency: string, locale: Locale): string {
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat(formatLocale[locale], {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(minor / 100);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(formatLocale[locale]).format(value);
}

type DateStyle = "date" | "dateLong" | "time" | "dateTime" | "weekday" | "dayMonth";

const dateOptions: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  date: { year: "numeric", month: "short", day: "numeric" },
  dateLong: { weekday: "long", year: "numeric", month: "long", day: "numeric" },
  time: { hour: "numeric", minute: "2-digit" },
  dateTime: { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  weekday: { weekday: "long" },
  dayMonth: { day: "numeric", month: "short" },
};

/** Formats an instant in the time zone of the place it happens in, never the device's. */
export function formatInstant(iso: string, timeZone: string, locale: Locale, style: DateStyle): string {
  return new Intl.DateTimeFormat(formatLocale[locale], { ...dateOptions[style], timeZone }).format(
    new Date(iso),
  );
}

/** The calendar date (YYYY-MM-DD) of an instant in a given time zone. */
export function localDateOf(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
