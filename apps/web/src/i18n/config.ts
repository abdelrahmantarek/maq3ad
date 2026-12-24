export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";

/** A name as the server sends it, in both languages. */
export type Localized = { ar: string; en: string };

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

/**
 * BCP 47 tags used for every number, price and date the site formats. Arabic is written with
 * the digits 0 to 9, like the scoreboard's and like phone numbers and booking codes.
 */
export const formatLocale: Record<Locale, string> = { ar: "ar-EG-u-nu-latn", en: "en-GB" };
