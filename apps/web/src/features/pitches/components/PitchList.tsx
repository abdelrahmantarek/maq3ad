"use client";

import { useEffect, useRef, useState } from "react";
import { useShuffle } from "@/components/motion/use-motion";
import { NoneInCity } from "@/components/shell/none-in-city";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { CloseIcon, PitchIcon, SearchIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { useCity } from "@/lib/city";
import { inCity } from "@/lib/city-of";
import { useLocale, useMessages } from "@/lib/messages";
import { plural } from "@/lib/text";
import { sports, type Area, type PitchSummary, type Sport } from "../api";
import { cityOf } from "../domain/city";
import {
  filterPitches,
  filtersToSearch,
  hasFilters,
  maxQueryLength,
  noFilters,
  parseFilters,
  type Cover,
  type PitchFilters,
} from "../domain/filters";
import { replaceUrlSearch, useUrlSearch } from "../hooks/use-url-search";
import { PitchCard } from "./PitchCard";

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
  const sportFilter = useRef<HTMLDivElement>(null);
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

  // On a phone the sports scroll sideways: the chosen one must be in sight, also from a link.
  useEffect(() => {
    const track = sportFilter.current?.querySelector("[role=radiogroup]");
    const current = track?.querySelector("input:checked")?.closest("label");
    if (!track || !current) return;
    const [around, inside] = [track.getBoundingClientRect(), current.getBoundingClientRect()];
    track.scrollBy({ left: inside.left + inside.width / 2 - (around.left + around.width / 2) });
  }, [filters.sport]);

  useEffect(
    () => () => {
      // A pause that ends after leaving must not touch the next page's address.
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  return (
    <div className="grid grid-cols-1 gap-1.5 md:gap-6">
      <section aria-label={t.list.filters} className="grid grid-cols-1 gap-2 md:gap-3">
        <div ref={sportFilter}>
          <Segmented<Sport | "all">
            label={t.list.sport}
            value={filters.sport ?? "all"}
            onChange={(sport) => apply({ sport: sport === "all" ? null : sport })}
            options={[
              { value: "all", label: t.list.allSports },
              ...offered.map((sport) => ({ value: sport, label: t.sports[sport] })),
            ]}
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:gap-3 lg:grid-cols-[minmax(0,1fr)_14rem_auto] lg:items-center">
          <Input
            type="search"
            name="q"
            label={t.list.search}
            hideLabel
            optional
            placeholder={t.list.search}
            start={<SearchIcon />}
            maxLength={maxQueryLength}
            autoComplete="off"
            enterKeyHint="search"
            value={filters.q}
            onChange={(event) => type(event.target.value)}
            onBlur={() => {
              if (typed === null) return;
              apply({});
              setTyped(null);
            }}
          />
          <Select
            name="area"
            label={t.list.area}
            hideLabel
            optional
            value={filters.area ?? ""}
            onChange={(event) => apply({ area: event.target.value || null })}
          >
            <option value="">{t.list.allAreas}</option>
            {areas.map((area) => (
              <option key={area.id} value={area.slug}>
                {area.name[locale]}
              </option>
            ))}
          </Select>
          <div className="sm:col-span-2 lg:col-span-1">
            <Segmented<Cover | "all">
              label={t.list.cover}
              block
              value={filters.cover ?? "all"}
              onChange={(cover) => apply({ cover: cover === "all" ? null : cover })}
              options={[
                { value: "all", label: t.list.allCovers },
                { value: "outdoor", label: t.covers.outdoor },
                { value: "indoor", label: t.covers.indoor },
              ]}
            />
          </div>
        </div>
      </section>

      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4">
        <p role="status" className="text-sm text-muted">
          {shown.length === 0 ? t.list.results.zero : plural(locale, shown.length, t.list.results)}
          {city ? ` · ${city[locale]}` : null}
        </p>
        {hasFilters(filters) ? (
          <Button variant="ghost" size="sm" className="arrive" icon={<CloseIcon className="size-4" />} onClick={clear}>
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
          icon={<PitchIcon />}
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
