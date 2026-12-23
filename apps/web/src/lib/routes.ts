import { locales, type Locale } from "@/i18n/config";

/** localePath("ar", "/matches") → "/ar/matches". Every internal link goes through it. */
export function localePath(locale: Locale, path: string = "/"): string {
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** The same page in the other language: "/ar/matches/x" → "/en/matches/x". */
export function swapLocale(pathname: string, to: Locale): string {
  const [, first, ...rest] = pathname.split("/");
  const known = (locales as readonly string[]).includes(first ?? "");
  const tail = (known ? rest : [first, ...rest]).filter(Boolean).join("/");
  return tail ? `/${to}/${tail}` : `/${to}`;
}

/** Whether a navigation entry covers the open page ("/matches" covers "/matches/abc"). */
export function isCurrent(pathname: string, href: string): boolean {
  if (/^\/[a-z]{2}$/.test(href)) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Cookie that remembers the language chosen in the header (listed on /cookies). */
export const localeCookie = "mq_locale";
