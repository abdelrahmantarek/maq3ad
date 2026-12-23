import { cacheLife, cacheTag } from "next/cache";
import { isApiError } from "@/lib/api";
import { pitchesApi, type Area, type PitchDetail, type PitchSummary } from "./api";

/**
 * Catalogue data for prerendered pages, shared by every visitor and refreshed in the
 * background. Anything about availability or the visitor is fetched in the browser.
 */

export const pitchesTag = "pitches";
const largestPage = 100;

export async function loadPitches(): Promise<PitchSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(pitchesTag);
  const all: PitchSummary[] = [];
  for (let page = 1; ; page++) {
    const { items, total } = await pitchesApi.listPitches({ page, pageSize: largestPage });
    all.push(...items);
    if (items.length === 0 || all.length >= total) return all;
  }
}

export async function loadAreas(): Promise<Area[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(pitchesTag);
  return pitchesApi.listAreas();
}

/** `null` for an unknown pitch: errors lose their type on the way out of a cached function. */
export async function loadPitch(slug: string): Promise<PitchDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(pitchesTag);
  try {
    return await pitchesApi.getPitch(slug);
  } catch (error) {
    if (isApiError(error, "not_found")) return null;
    throw error;
  }
}
