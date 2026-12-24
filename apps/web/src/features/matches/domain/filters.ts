import { searchKey, searchMatches } from "@maq3ad/controls/search";
import { localDateOf } from "@/lib/format";
import type { MatchSummary } from "../api/types";

/** What the visitor narrowed the list to. It lives in the address, so it can be shared. */
export type MatchFilters = {
  /** Words from the names of a team, a stadium or a city, as they were typed. */
  q: string | null;
  /** Slugs. */
  team: string | null;
  competition: string | null;
  /** YYYY-MM on the stadium's calendar. */
  month: string | null;
  /** YYYY-MM-DD on the stadium's calendar. */
  day: string | null;
};

export const noFilters: MatchFilters = { q: null, team: null, competition: null, month: null, day: null };

export const maxQueryLength = 60;

const shapes: Record<keyof MatchFilters, RegExp> = {
  q: /\S/,
  team: /^[a-z0-9-]{1,60}$/,
  competition: /^[a-z0-9-]{1,60}$/,
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  day: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
};
const names = Object.keys(shapes) as (keyof MatchFilters)[];

/** Reads the address; anything that cannot be a filter is left out. */
export function parseFilters(params: { get(name: string): string | null }): MatchFilters {
  const result = { ...noFilters };
  for (const name of names) {
    const value = params.get(name)?.trim().slice(0, maxQueryLength);
    if (value && shapes[name].test(value)) result[name] = value;
  }
  return result;
}

/** The same filters as a query string, with "?" when there are any. */
export function filterSearch(filters: MatchFilters): string {
  const params = new URLSearchParams();
  for (const name of names) if (filters[name]?.trim()) params.set(name, filters[name].trim());
  const text = params.toString();
  return text ? `?${text}` : "";
}

export const hasFilters = (filters: MatchFilters) => names.some((name) => filters[name] !== null);

const keys = new WeakMap<MatchSummary, string>();

/** What a search looks in: who plays and where, in both languages. */
function keyOf(match: MatchSummary): string {
  let key = keys.get(match);
  if (key === undefined) {
    const { home, away, stadium } = match;
    key = searchKey([home.name, away.name, stadium.name, stadium.city].flatMap(({ ar, en }) => [ar, en]).join(" "));
    keys.set(match, key);
  }
  return key;
}

export const dayOf = (match: MatchSummary) => localDateOf(match.kickoffAt, match.stadium.timeZone);

/** `except` leaves one filter out, to see what its other values would show. */
export function applyFilters(
  matches: readonly MatchSummary[],
  filters: MatchFilters,
  except: (keyof MatchFilters)[] = [],
): MatchSummary[] {
  const wanted = { ...filters };
  for (const name of except) wanted[name] = null;
  return matches.filter(
    (match) =>
      (!wanted.q || searchMatches(keyOf(match), wanted.q)) &&
      (!wanted.team || match.home.slug === wanted.team || match.away.slug === wanted.team) &&
      (!wanted.competition || match.competition.slug === wanted.competition) &&
      (!wanted.month || dayOf(match).startsWith(wanted.month)) &&
      (!wanted.day || dayOf(match) === wanted.day),
  );
}

/** Months (YYYY-MM) that have a match, in order. */
export function monthsOf(matches: readonly MatchSummary[]): string[] {
  return [...new Set(matches.map((match) => dayOf(match).slice(0, 7)))].sort();
}
