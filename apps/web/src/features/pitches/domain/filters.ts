import { sports, type Area, type PitchSummary, type Sport } from "../api/types";

export type Cover = "indoor" | "outdoor";
export type PitchFilters = { sport: Sport | null; area: string | null; cover: Cover | null; q: string };

export const noFilters: PitchFilters = { sport: null, area: null, cover: null, q: "" };
export const maxQueryLength = 60;

/**
 * Folds the spellings people mix when typing Arabic, and Arabic digits, before comparing.
 * NFKD splits hamza forms into a letter and a mark, and the marks are then dropped.
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/ٱ/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Reads filters from the address; values that mean nothing are ignored. */
export function parseFilters(params: Pick<URLSearchParams, "get">, areas: Area[]): PitchFilters {
  const sport = params.get("sport");
  const area = params.get("area");
  const cover = params.get("cover");
  return {
    sport: sports.find((value) => value === sport) ?? null,
    area: areas.find((value) => value.slug === area)?.slug ?? null,
    cover: cover === "indoor" || cover === "outdoor" ? cover : null,
    q: (params.get("q") ?? "").slice(0, maxQueryLength),
  };
}

export function filtersToSearch(filters: PitchFilters): string {
  const params = new URLSearchParams();
  if (filters.sport) params.set("sport", filters.sport);
  if (filters.area) params.set("area", filters.area);
  if (filters.cover) params.set("cover", filters.cover);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function hasFilters(filters: PitchFilters): boolean {
  return filtersToSearch(filters) !== "";
}

/** The search looks at pitch and facility names in both languages, like the server's `q`. */
export function filterPitches(pitches: PitchSummary[], filters: PitchFilters): PitchSummary[] {
  const words = normalizeText(filters.q).split(" ").filter(Boolean);
  return pitches.filter((pitch) => {
    if (filters.sport && pitch.sport !== filters.sport) return false;
    if (filters.area && pitch.facility.area.slug !== filters.area) return false;
    if (filters.cover && pitch.indoor !== (filters.cover === "indoor")) return false;
    if (words.length === 0) return true;
    const names = [pitch.name.ar, pitch.name.en, pitch.facility.name.ar, pitch.facility.name.en];
    const text = normalizeText(names.join(" "));
    return words.every((word) => text.includes(word));
  });
}

/** A short selection that shows different sports before repeating one. */
export function chooseFeatured(pitches: PitchSummary[], count: number): PitchSummary[] {
  const seen = new Set<Sport>();
  const firsts = pitches.filter(({ sport }) => !seen.has(sport) && seen.add(sport));
  const rest = pitches.filter((pitch) => !firsts.includes(pitch));
  return [...firsts, ...rest].slice(0, count);
}
