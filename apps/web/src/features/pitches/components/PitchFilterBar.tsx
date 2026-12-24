"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePresence } from "@/components/motion/use-motion";
import { Button, IconButton } from "@/components/ui/button";
import { ChipToggle } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { CloseIcon, FilterIcon, SearchIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { Area, Sport } from "../api";
import { maxQueryLength, type Cover, type PitchFilters } from "../domain/filters";
import { SportIcon } from "./SportIcon";

const covers: Cover[] = ["outdoor", "indoor"];
/** A field that floats over the paper, like the pills above it. */
const capsule = "rounded-full! border-line! bg-surface! shadow-pill";

/**
 * What narrows the list: the sports as a row of pills and one search field. The area and the kind
 * of pitch wait in a sheet behind one button on a phone; where there is room they stand beside
 * the search.
 */
export function PitchFilterBar({
  offered,
  areas,
  filters,
  found,
  onType,
  onTyped,
  onChange,
}: {
  /** The sports there are pitches for. */
  offered: readonly Sport[];
  areas: readonly Area[];
  /** With the words being typed. */
  filters: PitchFilters;
  /** How many pitches the filters leave. */
  found: number;
  onType: (q: string) => void;
  /** The visitor has left the search field. */
  onTyped: () => void;
  onChange: (next: Partial<PitchFilters>) => void;
}) {
  const locale = useLocale();
  const { list: t, sportsShort, covers: coverNames } = useMessages("pitches");
  const field = useRef<HTMLInputElement>(null);
  const pills = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const present = usePresence(open);
  const inSheet = Number(filters.area !== null) + Number(filters.cover !== null);

  // On a phone the sports scroll sideways: the chosen one must be in sight, also from a link.
  useEffect(() => {
    const track = pills.current?.querySelector("[role=radiogroup]");
    const chosen = track?.querySelector("input:checked")?.closest("label");
    if (!track || !chosen) return;
    const [around, inside] = [track.getBoundingClientRect(), chosen.getBoundingClientRect()];
    track.scrollBy({ left: inside.left + inside.width / 2 - (around.left + around.width / 2) });
  }, [filters.sport]);

  return (
    <form
      role="search"
      aria-label={t.filters}
      onSubmit={(event) => {
        event.preventDefault();
        // The phone's keyboard has done its part.
        field.current?.blur();
      }}
      className="grid grid-cols-1 gap-2.5 md:gap-4"
    >
      <div ref={pills} className="grid grid-cols-1">
        <Segmented<Sport | "all">
          label={t.sport}
          value={filters.sport ?? "all"}
          onChange={(sport) => onChange({ sport: sport === "all" ? null : sport })}
          options={(["all", ...offered] as const).map((sport) => ({
            value: sport,
            label: sport === "all" ? t.allSports : sportsShort[sport],
            icon: <SportIcon sport={sport} className="size-4 md:size-4.5" />,
          }))}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-[minmax(0,1fr)_auto] md:gap-3 lg:grid-cols-[minmax(0,1fr)_14rem_auto]">
        <div className="md:col-span-2 lg:col-span-1">
          <Input
            ref={field}
            type="search"
            name="q"
            label={t.search}
            hideLabel
            optional
            placeholder={t.search}
            start={<SearchIcon />}
            end={
              filters.q ? (
                <IconButton
                  label={t.clearSearch}
                  icon={<CloseIcon className="size-4" />}
                  className="arrive"
                  onClick={() => {
                    onType("");
                    field.current?.focus();
                  }}
                />
              ) : null
            }
            maxLength={maxQueryLength}
            autoComplete="off"
            enterKeyHint="search"
            value={filters.q}
            onChange={(event) => onType(event.target.value)}
            onBlur={onTyped}
            // In English the field's own padding on wide screens would win over the room for the icons.
            className={`${capsule} ps-11! ${filters.q ? "pe-11!" : "pe-3!"} [&::-webkit-search-cancel-button]:hidden`}
          />
        </div>
        <button
          type="button"
          data-filter-button=""
          aria-haspopup="dialog"
          aria-label={inSheet ? fill(t.chosen, { label: t.open, n: formatNumber(inSheet, locale) }) : t.open}
          onClick={() => setOpen(true)}
          className="relative grid size-10 place-items-center rounded-full border border-line bg-surface text-green shadow-pill press after:absolute after:-inset-0.5 md:hidden"
        >
          <FilterIcon />
          {inSheet ? (
            <span className="pick absolute -end-0.5 -top-0.5 grid size-4.5 place-items-center rounded-full bg-accent text-xs font-bold text-accent-ink">
              {formatNumber(inSheet, locale)}
            </span>
          ) : null}
        </button>
        <div className="hidden md:block">
          <Select
            name="area"
            label={t.area}
            hideLabel
            optional
            value={filters.area ?? ""}
            onChange={(event) => onChange({ area: event.target.value || null })}
            className={capsule}
          >
            <option value="">{t.allAreas}</option>
            {areas.map((area) => (
              <option key={area.id} value={area.slug}>
                {area.name[locale]}
              </option>
            ))}
          </Select>
        </div>
        <div className="hidden md:block">
          <Segmented<Cover | "all">
            label={t.cover}
            value={filters.cover ?? "all"}
            onChange={(cover) => onChange({ cover: cover === "all" ? null : cover })}
            options={[
              { value: "all", label: t.allCovers },
              ...covers.map((cover) => ({ value: cover, label: coverNames[cover] })),
            ]}
          />
        </div>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t.filters}
        footer={
          <>
            <Button block onClick={() => setOpen(false)}>
              {plural(locale, found, found === 0 ? { ...t.show, other: t.show.zero } : t.show)}
            </Button>
            {inSheet ? (
              <Button variant="ghost" block onClick={() => onChange({ area: null, cover: null })}>
                {t.reset}
              </Button>
            ) : null}
          </>
        }
      >
        {present ? (
          <div className="grid gap-5">
            <Choices label={t.area}>
              {areas.map((area) => (
                <ChipToggle
                  key={area.id}
                  pressed={filters.area === area.slug}
                  onClick={() => onChange({ area: filters.area === area.slug ? null : area.slug })}
                >
                  {area.name[locale]}
                </ChipToggle>
              ))}
            </Choices>
            <Choices label={t.cover}>
              {covers.map((cover) => (
                <ChipToggle
                  key={cover}
                  pressed={filters.cover === cover}
                  onClick={() => onChange({ cover: filters.cover === cover ? null : cover })}
                >
                  {coverNames[cover]}
                </ChipToggle>
              ))}
            </Choices>
          </div>
        ) : null}
      </Dialog>
    </form>
  );
}

/** Every value of one filter at once: pressing the chosen one again lets go of it. */
function Choices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-bold">{label}</legend>
      <div className="flex flex-wrap gap-x-1.5 gap-y-3">{children}</div>
    </fieldset>
  );
}
