import { locales } from "@/i18n/config";

/** The names of the pages below the main sections, as the phone's top bar shows them. */
export type InnerPage =
  | "match"
  | "seats"
  | "pitch"
  | "checkout"
  | "booking"
  | "account"
  | "login"
  | "register"
  | "password"
  | "verify"
  | "terms"
  | "privacy"
  | "cancellation"
  | "cookies"
  | "contact";

export type PageBar =
  | { kind: "tab" | "other" }
  | {
      kind: "inner";
      name: InnerPage;
      /** Where "back" leads when the visitor came from outside the site; without the language. */
      parent: string;
    };

type Rule = [path: RegExp, name: InnerPage, parent: string | ((slug: string) => string)];

const rules: readonly Rule[] = [
  [/^\/matches\/([^/]+)$/, "match", "/matches"],
  [/^\/matches\/([^/]+)\/seats$/, "seats", (slug) => `/matches/${slug}`],
  [/^\/checkout\/tickets\/([^/]+)$/, "checkout", (slug) => `/matches/${slug}/seats`],
  [/^\/checkout\/pitch\/[^/]+$/, "checkout", "/bookings"],
  [/^\/pitches\/[^/]+$/, "pitch", "/pitches"],
  [/^\/bookings\/(?:tickets|pitches)\/[^/]+$/, "booking", "/bookings"],
  [/^\/account$/, "account", "/"],
  [/^\/login$/, "login", "/"],
  [/^\/register$/, "register", "/"],
  [/^\/(?:forgot|reset)-password$/, "password", "/login"],
  [/^\/verify-email$/, "verify", "/"],
  [/^\/terms$/, "terms", "/"],
  [/^\/privacy$/, "privacy", "/"],
  [/^\/cancellation$/, "cancellation", "/"],
  [/^\/cookies$/, "cookies", "/"],
  [/^\/contact$/, "contact", "/"],
];

const tabs = ["/matches", "/pitches", "/bookings", "/calendar"];

function withoutLocale(pathname: string): string {
  const [, first = "", ...rest] = pathname.split("/");
  if (!(locales as readonly string[]).includes(first)) return pathname;
  return `/${rest.filter(Boolean).join("/")}`;
}

/** What the phone's top bar shows on a page: the site's name on a main section, else its title and the way back. */
export function pageBar(pathname: string): PageBar {
  const path = withoutLocale(pathname);
  if (tabs.includes(path)) return { kind: "tab" };
  for (const [pattern, name, parent] of rules) {
    const found = pattern.exec(path);
    if (found) return { kind: "inner", name, parent: typeof parent === "string" ? parent : parent(found[1] ?? "") };
  }
  return { kind: "other" };
}

/**
 * Whether "back" may simply step back to the page the visitor came from. Not out of a booking,
 * where the page before is the checkout that made it, and not into a sign-in that is done.
 */
export function mayStepBack(from: string, to: string | null | undefined): boolean {
  if (!to) return false;
  const here = pageBar(from);
  const there = pageBar(to);
  // Choosing seats goes in steps on one page: the stadium, a block, a seat and the view from it.
  if (from === to) return here.kind === "inner" && here.name === "seats";
  if (withoutLocale(from) === withoutLocale(to)) return false;
  if (here.kind === "inner" && here.name === "booking") return false;
  return !(there.kind === "inner" && ["login", "register", "password", "verify"].includes(there.name));
}
