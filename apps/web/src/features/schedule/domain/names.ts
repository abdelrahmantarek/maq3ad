import type { Locale } from "@/i18n/config";
import { siteDigits } from "@/lib/format";
import type { ScheduleItem } from "../api/types";

type Localized = { ar: string; en: string };

/** A text of the API in one language, its numbers written like all others on the site: "الجولة 6". */
export const textOf = (text: Localized, locale: Locale): string => siteDigits(text[locale]);

/** "ملعب الواحة الكبير، الرياض" */
export function placeLine(item: Pick<ScheduleItem, "place">, locale: Locale): string {
  const { name, city } = item.place;
  return [textOf(name, locale), textOf(city, locale)].join(locale === "ar" ? "، " : ", ");
}

/** The same under the booking's title, which is often the name of the venue already: then only the part of town. */
export function whereabouts(item: Pick<ScheduleItem, "title" | "place">, locale: Locale): string {
  const named = textOf(item.place.name, locale) === textOf(item.title, locale);
  return named ? textOf(item.place.city, locale) : placeLine(item, locale);
}

/** The competition and round, or the sport: the subtitle without what the title and the place say already. */
export function detailLine(item: Pick<ScheduleItem, "title" | "subtitle" | "place">, locale: Locale): string {
  const said = [textOf(item.title, locale), textOf(item.place.name, locale)];
  return textOf(item.subtitle, locale)
    .split(" · ")
    .filter((part) => !said.includes(part))
    .join(" · ");
}

export type TeamName = { slug: string; name: Localized };

/**
 * The two teams of a match, read from its title ("Oasis Falcons v Marsa Stars"): the schedule has
 * no field for them. `null` for a pitch, and for a title that is not two names.
 */
export function teamsOf(item: Pick<ScheduleItem, "kind" | "title">): [TeamName, TeamName] | null {
  if (item.kind !== "match") return null;
  const en = item.title.en.split(" v ");
  const ar = item.title.ar.split(" × ");
  const [home, away] = en.map((name, index) => ({
    slug: name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: { ar: ar[index] ?? name, en: name },
  }));
  return en.length === 2 && ar.length === 2 && home && away ? [home, away] : null;
}
