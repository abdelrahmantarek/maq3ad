"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePresence } from "@/components/motion/use-motion";
import { Button, IconButton } from "@/components/ui/button";
import { Chip, ChipToggle } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { CloseIcon, FilterIcon, SearchIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { formatDay, formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { Localized, MatchSummary } from "../api/types";
import { maxQueryLength, type MatchFilters } from "../domain/filters";
import { TeamCrest } from "./TeamCrest";

type Named = { slug: string; name: Localized };

/**
 * What narrows the list: one search field, the competitions as a row of pills, and the team and
 * the month. On a phone these two wait in a sheet behind one button; where there is room they
 * are lists beside the search.
 */
export function MatchFilterBar({
  matches,
  months,
  filters,
  found,
  onType,
  onTyped,
  onChange,
}: {
  /** What can be chosen from. */
  matches: readonly MatchSummary[];
  months: readonly string[];
  /** With the words being typed. */
  filters: MatchFilters;
  /** How many matches the filters leave. */
  found: number;
  onType: (q: string) => void;
  /** The visitor has left the search field. */
  onTyped: () => void;
  onChange: (next: Partial<MatchFilters>) => void;
}) {
  const t = useMessages("matches").filters;
  const locale = useLocale();
  const field = useRef<HTMLInputElement>(null);
  const pills = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const present = usePresence(open);

  const byName = <T extends Named>(items: T[]): T[] =>
    [...new Map(items.map((item) => [item.slug, item])).values()].sort((a, b) =>
      a.name[locale].localeCompare(b.name[locale], locale),
    );
  const teams = byName(matches.flatMap((match) => [match.home, match.away]));
  const competitions = byName(matches.map((match) => match.competition));
  const monthName = (month: string) => formatDay(`${month}-01`, locale, "monthYear");

  const chooseTeam = (team: string | null) => onChange({ team, day: null });
  const chooseMonth = (month: string | null) => onChange({ month, day: null });
  const inSheet = Number(filters.team !== null) + Number(filters.month !== null);

  // The pills scroll sideways on a phone: the chosen one must be in sight, also from a link.
  useEffect(() => {
    const track = pills.current?.querySelector("[role=radiogroup]");
    const chosen = track?.querySelector("input:checked")?.closest("label");
    if (!track || !chosen) return;
    const [around, inside] = [track.getBoundingClientRect(), chosen.getBoundingClientRect()];
    track.scrollBy({ left: inside.left + inside.width / 2 - (around.left + around.width / 2) });
  }, [filters.competition]);

  return (
    <form
      role="search"
      aria-label={t.label}
      onSubmit={(event) => {
        event.preventDefault();
        // The phone's keyboard has done its part.
        field.current?.blur();
      }}
      className="@container grid grid-cols-1 gap-2.5 md:gap-4"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 md:grid-cols-2 md:gap-3 @min-[42rem]:grid-cols-[minmax(0,1fr)_12rem_11rem]">
        <div className="md:col-span-2 @min-[42rem]:col-span-1">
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
            value={filters.q ?? ""}
            onChange={(event) => onType(event.target.value)}
            onBlur={onTyped}
            className="rounded-full! border-line! bg-surface! ps-11! shadow-pill [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={inSheet ? fill(t.chosen, { label: t.open, n: formatNumber(inSheet, locale) }) : t.open}
          onClick={() => setOpen(true)}
          className="relative grid size-10 place-items-center rounded-full border border-line bg-surface text-green shadow-pill press after:absolute after:-inset-0.5 md:hidden"
        >
          <FilterIcon />
          {inSheet ? (
            <span className="stamp absolute -end-0.5 -top-0.5 grid size-4.5 place-items-center rounded-full bg-accent text-xs font-bold text-accent-ink">
              {formatNumber(inSheet, locale)}
            </span>
          ) : null}
        </button>
        <div className="hidden md:block">
          <Select
            label={t.team}
            hideLabel
            value={filters.team ?? ""}
            onChange={(event) => chooseTeam(event.target.value || null)}
            className="rounded-full! border-line! bg-surface! shadow-pill"
          >
            <option value="">{t.allTeams}</option>
            {teams.map((team) => (
              <option key={team.slug} value={team.slug}>
                {team.name[locale]}
              </option>
            ))}
          </Select>
        </div>
        <div className="hidden md:block">
          <Select
            label={t.month}
            hideLabel
            value={filters.month ?? ""}
            onChange={(event) => chooseMonth(event.target.value || null)}
            className="rounded-full! border-line! bg-surface! shadow-pill"
          >
            <option value="">{t.allMonths}</option>
            {months.map((month) => (
              <option key={month} value={month}>
                {monthName(month)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {competitions.length > 1 ? (
        <div ref={pills} className="grid grid-cols-1">
          <Segmented
            label={t.competition}
            value={filters.competition ?? ""}
            onChange={(competition) => onChange({ competition: competition || null, day: null })}
            options={[
              { value: "", label: t.all },
              ...competitions.map(({ slug, name }) => ({ value: slug, label: name[locale] })),
            ]}
          />
        </div>
      ) : null}

      {inSheet ? (
        <div className="flex flex-wrap gap-1.5 md:hidden">
          {[
            { name: teams.find(({ slug }) => slug === filters.team)?.name[locale], letGo: () => chooseTeam(null) },
            { name: filters.month && monthName(filters.month), letGo: () => chooseMonth(null) },
          ].map(({ name, letGo }) =>
            name ? (
              <Chip key={name} tone="green" className="arrive" removeLabel={fill(t.remove, { name })} onRemove={letGo}>
                {name}
              </Chip>
            ) : null,
          )}
        </div>
      ) : null}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t.label}
        footer={
          <>
            <Button block onClick={() => setOpen(false)}>
              {plural(locale, found, found === 0 ? { ...t.show, other: t.show.zero } : t.show)}
            </Button>
            {inSheet ? (
              <Button variant="ghost" block onClick={() => onChange({ team: null, month: null, day: null })}>
                {t.reset}
              </Button>
            ) : null}
          </>
        }
      >
        {present ? (
          <div className="grid gap-5">
            <Choices label={t.team}>
              {teams.map((team) => (
                <ChipToggle
                  key={team.slug}
                  pressed={filters.team === team.slug}
                  onClick={() => chooseTeam(filters.team === team.slug ? null : team.slug)}
                >
                  <TeamCrest team={team} locale={locale} className="size-5" />
                  {team.name[locale]}
                </ChipToggle>
              ))}
            </Choices>
            <Choices label={t.month}>
              {months.map((month) => (
                <ChipToggle
                  key={month}
                  pressed={filters.month === month}
                  onClick={() => chooseMonth(filters.month === month ? null : month)}
                >
                  {monthName(month)}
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
