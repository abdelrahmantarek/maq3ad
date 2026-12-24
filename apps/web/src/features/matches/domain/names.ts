import type { Locale } from "@/i18n/config";
import { formatInstant, siteDigits } from "@/lib/format";
import { fill } from "@/lib/text";
import type { MatchSummary } from "../api/types";

type Texts = { versus: string; roundOf: string };

/** "Oasis Falcons v Marsa Stars" */
export function matchName(match: Pick<MatchSummary, "home" | "away">, locale: Locale, t: Texts): string {
  return fill(t.versus, { home: match.home.name[locale], away: match.away.name[locale] });
}

/** "Silver Palm Cup, final", or the competition alone. A round's number is written in the site's digits. */
export function roundName(match: Pick<MatchSummary, "competition" | "round">, locale: Locale, t: Texts): string {
  const competition = match.competition.name[locale];
  return match.round ? fill(t.roundOf, { competition, round: siteDigits(match.round[locale]) }) : competition;
}

/** "Grand Oasis Stadium, Oasis City" */
export function placeName(stadium: MatchSummary["stadium"], locale: Locale, t: { placeOf: string }): string {
  return fill(t.placeOf, { stadium: stadium.name[locale], city: stadium.city[locale] });
}

/** One sentence that tells this match from every other: who, when, where and in which round. */
export function matchSummary(
  match: Pick<MatchSummary, "home" | "away" | "competition" | "round" | "stadium" | "kickoffAt">,
  locale: Locale,
  t: Texts & { placeOf: string; summary: string },
): string {
  return fill(t.summary, {
    match: matchName(match, locale, t),
    date: formatInstant(match.kickoffAt, match.stadium.timeZone, locale, "dateLong"),
    place: placeName(match.stadium, locale, t),
    round: roundName(match, locale, t),
  });
}
