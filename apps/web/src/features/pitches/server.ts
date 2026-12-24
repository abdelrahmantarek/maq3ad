import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isApiError } from "@/lib/api";
import { pitchesApi, type Area, type PitchDetail, type PitchSummary } from "./api";
import { readAllPitches } from "./api/catalogue";

/**
 * Catalogue data for prerendered pages, shared by every visitor and refreshed in the
 * background. Anything about availability or the visitor is fetched in the browser.
 */

/** The API clears this tag when staff change a pitch. */
const pitchesTag = "pitches";
/** Nothing worth keeping: the next visit asks again, and meanwhile the browser does. */
const retrySoon = { stale: 300, revalidate: 1, expire: 300 };

/**
 * The site can be built while the API is down: the pages then hold `null` and read in the
 * browser until they are made again. Once the site runs, a failure is thrown instead, so
 * that Next keeps serving the last good page.
 */
const building = () => process.env.NEXT_PHASE === "phase-production-build";

export async function loadPitches(): Promise<PitchSummary[] | null> {
  "use cache";
  cacheTag(pitchesTag);
  try {
    const pitches = await readAllPitches();
    cacheLife("hours");
    return pitches;
  } catch (error) {
    if (!building()) throw error;
    cacheLife(retrySoon);
    return null;
  }
}

export async function loadAreas(): Promise<Area[] | null> {
  "use cache";
  cacheTag(pitchesTag);
  try {
    const areas = await pitchesApi.listAreas();
    cacheLife("hours");
    return areas;
  } catch (error) {
    if (!building()) throw error;
    cacheLife(retrySoon);
    return null;
  }
}

/** "missing" for an unknown pitch: errors lose their type on the way out of a cached function. */
export async function loadPitch(slug: string): Promise<PitchDetail | "missing" | null> {
  "use cache";
  cacheTag(pitchesTag);
  try {
    const pitch = await pitchesApi.getPitch(slug);
    cacheLife("hours");
    return pitch;
  } catch (error) {
    if (isApiError(error, "not_found")) {
      cacheLife("minutes");
      return "missing";
    }
    if (!building()) throw error;
    cacheLife(retrySoon);
    return null;
  }
}

/** Pitches to build in advance. Never empty: Next needs one to check the page with. */
export async function pitchParams(): Promise<{ slug: string }[]> {
  const slugs = (await loadPitches())?.map(({ slug }) => ({ slug })) ?? [];
  return slugs.length > 0 ? slugs : [{ slug: "none" }];
}
