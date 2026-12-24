import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { readSeason } from "@/features/matches/server/season";
import { cityOf } from "@/features/pitches/domain/city";
import { loadPitches } from "@/features/pitches/server";
import type { Localized } from "@/i18n/config";

/**
 * The cities that have a match or a pitch, for the header's choice. Every page carries them, so
 * they keep for hours, whatever the lists they come from do; without an answer from the API there
 * is no choice to offer, and no page fails for it.
 */
export async function loadCities(): Promise<Localized[]> {
  "use cache";
  cacheTag("matches", "pitches");
  const [season, pitches] = await Promise.all([readSeason().catch(() => null), loadPitches().catch(() => null)]);
  if (season && pitches) cacheLife("hours");
  else cacheLife({ stale: 300, revalidate: 1, expire: 86_400 });
  const all = [...(season?.data ?? []).map((match) => match.stadium.city), ...(pitches ?? []).flatMap((pitch) => cityOf(pitch) ?? [])];
  return [...new Map(all.map((city) => [city.en, { ar: city.ar, en: city.en }])).values()];
}
