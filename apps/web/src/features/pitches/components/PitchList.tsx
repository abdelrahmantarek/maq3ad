"use client";

import { useEffect, useRef, useState } from "react";
import { useShuffle } from "@/components/motion/use-motion";
import { NoneInCity } from "@/components/shell/none-in-city";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CloseIcon, SearchIcon } from "@/components/ui/icons";
import { useCity } from "@/lib/city";
import { inCity } from "@/lib/city-of";
import { useLocale, useMessages } from "@/lib/messages";
import { plural } from "@/lib/text";
import { sports, type Area, type PitchSummary } from "../api";
import { cityOf } from "../domain/city";
import {
  filterPitches,
  filtersToSearch,
  hasFilters,
  noFilters,
  parseFilters,
  type PitchFilters,
} from "../domain/filters";
import { replaceUrlSearch, useUrlSearch } from "../hooks/use-url-search";
import { PitchCard } from "./PitchCard";
import { PitchFilterBar } from "./PitchFilterBar";

const typingPause = 300;

/**
 * Every pitch with its filters. The filters live in the address, so a filtered list can be
 * shared and survives going back; filtering itself happens here, without a request.
 */
export function PitchList(all: { pitches: PitchSummary[]; areas: Area[] }) {
  const city = useCity();
  const pitches = all.pitches.filter((pitch) => inCity(cityOf(pitch), city));
  const areas = all.areas.filter((area) => inCity(area.city, city));
  const locale = useLocale();
  const t = useMessages("pitches");
  const inAddress = parseFilters(new URLSearchParams(useUrlSearch()), areas);
  /** What is being typed, ahead of the address while the visitor is still typing. */
  const [typed, setTyped] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const filters: PitchFilters = { ...inAddress, q: typed ?? inAddress.q };
  const shown = filterPitches(pitches, filters);
  const { list, hold } = useShuffle<HTMLUListElement>();
  const offered = sports.filter((sport) => pitches.some((pitch) => pitch.sport === sport));

  function apply(change: Partial<PitchFilters>) {
    hold();
    clearTimeout(timer.current);
    replaceUrlSearch(filtersToSearch({ ...filters, ...change }));
  }

  function type(q: string) {
    hold();
    setTyped(q);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => replaceUrlSearch(filtersToSearch({ ...filters, q })), typingPause);
  }

  function clear() {
    setTyped(null);
    apply(noFilters);
  }

  useEffect(
    () => () => {
      // A pause that ends after leaving must not touch the next page's address.
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  return (
    <div className="grid grid-cols-1 gap-1.5 md:gap-5">
      <PitchFilterBar
        offered={offered}
        areas={areas}
        filters={filters}
        found={shown.length}
        onType={type}
        onTyped={() => {
          if (typed === null) return;
          apply({});
          setTyped(null);
        }}
        onChange={apply}
      />

      <div className="flex min-h-8 flex-wrap items-center gap-x-2 md:min-h-11 md:gap-x-3">
        <p role="status" className="text-sm text-muted">
          {shown.length === 0 ? t.list.results.zero : plural(locale, shown.length, t.list.results)}
          {city ? ` · ${city[locale]}` : null}
        </p>
        {hasFilters(filters) ? (
          <Button variant="ghost" size="sm" className="arrive px-2!" icon={<CloseIcon className="size-4" />} onClick={clear}>
            {t.list.clear}
          </Button>
        ) : null}
      </div>

      {shown.length > 0 ? (
        <ul ref={list} className="grid gap-3 md:gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {shown.map((pitch) => (
            <li key={pitch.id} data-piece="">
              <PitchCard pitch={pitch} locale={locale} t={t} />
            </li>
          ))}
        </ul>
      ) : city && pitches.length === 0 ? (
        <NoneInCity city={city} of="pitches" />
      ) : (
        <EmptyState
          icon={<SearchIcon />}
          title={t.list.emptyTitle}
          action={
            <Button variant="secondary" onClick={clear}>
              {t.list.clear}
            </Button>
          }
        >
          {t.list.emptyText}
        </EmptyState>
      )}
    </div>
  );
}
