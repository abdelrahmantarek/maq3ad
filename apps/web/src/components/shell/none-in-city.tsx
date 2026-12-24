"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { MapPinIcon } from "@/components/ui/icons";
import type { Localized } from "@/i18n/config";
import { chooseCity } from "@/lib/city";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";

/** A list that is empty only because of the city chosen in the header, and the way out of it. */
export function NoneInCity({ city, of, headingLevel }: { city: Localized; of: "matches" | "pitches"; headingLevel?: 2 | 3 }) {
  const t = useMessages("common").city;
  const locale = useLocale();
  return (
    <EmptyState
      icon={<MapPinIcon />}
      title={fill(of === "matches" ? t.noMatchesTitle : t.noPitchesTitle, { city: city[locale] })}
      headingLevel={headingLevel}
      action={
        <Button variant="secondary" onClick={() => chooseCity(null)}>
          {t.showAll}
        </Button>
      }
    >
      {t.emptyText}
    </EmptyState>
  );
}
