import type { Dictionary, Locale } from "@/i18n";
import { inCity } from "@/lib/city-of";
import type { PitchSummary } from "../api";
import { cityOf } from "../domain/city";
import { chooseFeatured } from "../domain/filters";
import { PitchCard } from "./PitchCard";
import { PitchesOfCity } from "./PitchesOfCity";

/** A few pitches of all cities, and a few of each. */
export function FeaturedPitches({
  pitches,
  count,
  locale,
  t,
}: {
  pitches: PitchSummary[];
  count: number;
  locale: Locale;
  t: Dictionary["pitches"];
}) {
  const choose = (from: PitchSummary[]) =>
    chooseFeatured(from, count).map((pitch) => ({
      id: pitch.id,
      card: <PitchCard pitch={pitch} locale={locale} t={t} headingLevel={3} />,
    }));
  const cities = new Map(pitches.flatMap((pitch) => cityOf(pitch) ?? []).map((city) => [city.en, city]));
  return (
    <PitchesOfCity
      all={choose(pitches)}
      byCity={Object.fromEntries(
        [...cities].map(([name, city]) => [name, choose(pitches.filter((pitch) => inCity(cityOf(pitch), city)))]),
      )}
    />
  );
}
