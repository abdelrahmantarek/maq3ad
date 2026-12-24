import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isApiError } from "@/lib/api";
import { matchesApi, type MatchDetail, type MatchSummary } from "../api";
import { planOf, type StadiumPaths } from "../domain/plan";
import type { Snapshot } from "../use-latest";

/** Matches change with every sale, so a page is never much older than a minute. */
const fresh = { stale: 300, revalidate: 60, expire: 86_400 };
/** Nothing worth keeping: the next visit asks again, and meanwhile the browser does. */
const retrySoon = { stale: 300, revalidate: 1, expire: 300 };

/**
 * The site can be built while the API is down; pages then fetch in the browser. Once it
 * runs, a failure is thrown instead, so that Next keeps serving the last good page.
 */
const building = () => process.env.NEXT_PHASE === "phase-production-build";

/** Every upcoming match. A season of eight teams fits one page of the API. */
export async function readSeason(): Promise<Snapshot<MatchSummary[]> | null> {
  "use cache";
  cacheTag("matches");
  try {
    const { items } = await matchesApi.listMatches({ pageSize: 100 });
    cacheLife(fresh);
    return { data: items, readAt: Date.now() };
  } catch (error) {
    if (!building()) throw error;
    cacheLife(retrySoon);
    return null;
  }
}

/** The match that was next when the season was read, or null when there is none or the API could not be asked. */
export async function readNextMatch(): Promise<MatchSummary | null> {
  const season = await readSeason();
  if (!season) return null;
  return season.data.find((match) => match.salesStatus !== "cancelled" && Date.parse(match.kickoffAt) > season.readAt) ?? null;
}

/** `missing` when there is no such match, `null` when the API could not be asked. */
export async function readMatch(slug: string): Promise<Snapshot<MatchDetail> | "missing" | null> {
  "use cache";
  cacheTag("matches", `match:${slug}`);
  try {
    const match = await matchesApi.getMatch(slug);
    cacheLife(fresh);
    return { data: match, readAt: Date.now() };
  } catch (error) {
    if (isApiError(error, "not_found")) {
      cacheLife(retrySoon);
      return "missing";
    }
    if (!building()) throw error;
    cacheLife(retrySoon);
    return null;
  }
}

/**
 * The shapes of the stadium as the match is sold with it. They change with the match's prices
 * and hardly ever otherwise, and a page can do without.
 */
export async function readPlan(slug: string): Promise<StadiumPaths | null> {
  "use cache";
  cacheTag("matches", `match:${slug}`);
  try {
    const match = await matchesApi.getMatch(slug);
    const plan = planOf(await matchesApi.getLayout(match.stadium.slug, match.layoutVersion), match.categories);
    cacheLife("days");
    return plan;
  } catch {
    cacheLife(retrySoon);
    return null;
  }
}

/** Matches to build in advance. Never empty: Next needs one to check the page with. */
export async function matchParams(): Promise<{ slug: string }[]> {
  const season = await readSeason();
  const slugs = season?.data.map((match) => ({ slug: match.slug })) ?? [];
  return slugs.length > 0 ? slugs : [{ slug: "none" }];
}
