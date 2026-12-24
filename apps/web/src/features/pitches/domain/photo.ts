import type { Sport } from "../api/types";

/** A file in public/photos and the point of it that stays in sight when it is cropped. */
type Photo = { src: string; at: string };

const photo = (name: string, at = "50% 50%"): Photo => ({ src: `/photos/${name}.jpg`, at });

const bySlug = new Map<string, Photo>([
  ["nakheel-5", photo("nakheel-5", "50% 60%")],
  ["marsa-7", photo("marsa-7", "50% 55%")],
  ["zaytoun-padel", photo("zaytoun-padel")],
  ["rawda-tennis", photo("rawda-tennis")],
  ["midan-basket", photo("midan-basket")],
  ["nakheel-padel", photo("nakheel-padel")],
  ["waterfront-tennis", photo("waterfront-tennis")],
  ["centre-5", photo("nakheel-5", "80% 30%")],
]);

const bySport: Record<Sport, Photo> = {
  football5: bySlug.get("nakheel-5")!,
  football7: bySlug.get("marsa-7")!,
  padel: bySlug.get("zaytoun-padel")!,
  tennis: bySlug.get("rawda-tennis")!,
  basketball: bySlug.get("midan-basket")!,
};

/** A pitch that staff add has no picture of its own yet: it gets its sport's. */
export const photoOf = (slug: string, sport: Sport): Photo => bySlug.get(slug) ?? bySport[sport];
