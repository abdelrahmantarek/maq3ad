import type { Dictionary, Locale } from "@/i18n";
import type { PitchSummary } from "../api";
import { PitchCard } from "./PitchCard";

export function FeaturedPitches({
  pitches,
  locale,
  t,
}: {
  pitches: PitchSummary[];
  locale: Locale;
  t: Dictionary["pitches"];
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
      {pitches.map((pitch) => (
        <li key={pitch.id} className="sm:max-lg:last:hidden">
          <PitchCard pitch={pitch} locale={locale} t={t} headingLevel={3} />
        </li>
      ))}
    </ul>
  );
}
