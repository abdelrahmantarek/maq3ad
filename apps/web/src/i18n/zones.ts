import type { Locale } from "./config";

/** How a time zone is named next to a time, so nobody has to guess whose clock it is. */
const zones: Record<string, Record<Locale, string>> = {
  "Africa/Cairo": { ar: "بتوقيت القاهرة", en: "Cairo time" },
};

export function zoneName(timeZone: string, locale: Locale): string {
  const known = zones[timeZone];
  if (known) return known[locale];
  return timeZone.split("/").pop()?.replace(/_/g, " ") ?? timeZone;
}
