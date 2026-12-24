"use client";

import type { CSSProperties, ReactNode } from "react";
import { NoneInCity } from "@/components/shell/none-in-city";
import { useCity } from "@/lib/city";

export type Pick = { id: string; card: ReactNode };

/**
 * The home page's pitches, narrowed to the city chosen in the header. The server draws the cards
 * and chooses a few for each city (`all` is the choice without one); this only says which to show.
 */
export function PitchesOfCity({ all, byCity }: { all: Pick[]; byCity: Record<string, Pick[]> }) {
  const city = useCity();
  const shown = city ? (byCity[city.en] ?? []) : all;
  if (city && shown.length === 0) return <NoneInCity city={city} of="pitches" headingLevel={3} />;
  return (
    <ul className="grid gap-2.5 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
      {shown.map(({ id, card }, index) => (
        <li
          key={id}
          className="md:max-lg:last:odd:hidden"
          data-reveal="up"
          style={{ "--i": index } as CSSProperties}
        >
          {card}
        </li>
      ))}
    </ul>
  );
}
