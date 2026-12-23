import type { Locale } from "./config";
import type { Dictionary } from "./ar";

export type { Dictionary };
export * from "./config";

const loaders: Record<Locale, () => Promise<Dictionary>> = {
  ar: () => import("./ar").then((m) => m.default),
  en: () => import("./en").then((m) => m.default),
};

export function getDictionary(locale: Locale): Promise<Dictionary> {
  return loaders[locale]();
}

/** Picks the text of the active language from catalogue data sent by the API. */
export function pick(text: { ar: string; en: string }, locale: Locale): string {
  return text[locale];
}
