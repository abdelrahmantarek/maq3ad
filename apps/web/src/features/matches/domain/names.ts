import type { Locale } from "@/i18n/config";
import { fill } from "@/lib/text";
import type { MatchSummary } from "../api/types";

type Texts = { versus: string; roundOf: string };

/** "Oasis Falcons v Marsa Stars" */
export function matchName(match: Pick<MatchSummary, "home" | "away">, locale: Locale, t: Texts): string {
  return fill(t.versus, { home: match.home.name[locale], away: match.away.name[locale] });
}

/** "Silver Palm Cup, final", or the competition alone. */
export function roundName(match: Pick<MatchSummary, "competition" | "round">, locale: Locale, t: Texts): string {
  const competition = match.competition.name[locale];
  return match.round ? fill(t.roundOf, { competition, round: match.round[locale] }) : competition;
}

/** "Grand Oasis Stadium, Oasis City" */
export function placeName(stadium: MatchSummary["stadium"], locale: Locale, t: { placeOf: string }): string {
  return fill(t.placeOf, { stadium: stadium.name[locale], city: stadium.city[locale] });
}
