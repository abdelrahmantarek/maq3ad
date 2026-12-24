"use client";

import { SelectControl } from "@maq3ad/controls/select";
import { useEffect } from "react";
import { MapPinIcon } from "@/components/ui/icons";
import type { Localized } from "@/i18n/config";
import { chooseCity, useCity } from "@/lib/city";
import { useLocale, useMessages } from "@/lib/messages";

/** Which city's matches and pitches the site lists. "All" until the visitor chooses one. */
export function CityPicker({ cities }: { cities: Localized[] }) {
  const t = useMessages("common");
  const locale = useLocale();
  const city = useCity();
  const known = city === null || cities.length === 0 || cities.some(({ en }) => en === city.en);

  // A city that has nothing left would leave every list empty, without a way to see why.
  useEffect(() => {
    if (!known) chooseCity(null);
  }, [known]);

  if (cities.length === 0) return null;
  return (
    <div data-site-bar="" className="relative min-w-0 text-sm font-bold text-green">
      <MapPinIcon className="pointer-events-none absolute start-2 top-1/2 z-1 size-3.75 -translate-y-1/2 md:size-4.5 md:start-3 @min-[58rem]:start-4" />
      <SelectControl
        aria-label={t.city.label}
        title={t.city.label}
        labels={{ search: t.ui.search, empty: t.ui.noResults, close: t.actions.close }}
        value={known ? (city?.en ?? "") : ""}
        onChange={({ target }) => chooseCity(cities.find(({ en }) => en === target.value) ?? null)}
        className={
          "relative min-h-8 max-w-36 rounded-full border border-line bg-surface ps-7 pe-1.5 shadow-raised press " +
          "hover:border-line-strong after:absolute after:inset-x-0 after:-inset-y-1.5 " +
          "md:min-h-11 md:max-w-52 md:min-w-max md:ps-8.5 md:pe-2 md:after:hidden @min-[58rem]:gap-2 @min-[58rem]:ps-10 @min-[58rem]:pe-3.5"
        }
      >
        <option value="">{t.city.all}</option>
        {cities.map((option) => (
          <option key={option.en} value={option.en}>
            {option[locale]}
          </option>
        ))}
      </SelectControl>
    </div>
  );
}
