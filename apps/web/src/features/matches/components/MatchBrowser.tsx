"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useShuffle } from "@/components/motion/use-motion";
import { NoneInCity } from "@/components/shell/none-in-city";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Select } from "@/components/ui/field";
import { CalendarIcon, SeatIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useCity } from "@/lib/city";
import { inCity } from "@/lib/city-of";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import { matchesApi, type Localized, type MatchSummary } from "../api";
import { applyFilters, dayOf, filterSearch, hasFilters, monthsOf, noFilters, parseFilters, type MatchFilters } from "../domain/filters";
import { useLatest, type Snapshot } from "../use-latest";
import { MatchCard } from "./MatchCard";
import { MonthCalendar } from "./MonthCalendar";

type Season = Snapshot<MatchSummary[]> | null;

/** The season, narrowed by what the address says. */
export function MatchBrowser({ season }: { season: Season }) {
  return <Browser season={season} filters={parseFilters(useSearchParams())} />;
}

/** The same page before the address is known: every match, so nothing is missing from it. */
export function MatchBrowserFallback({ season }: { season: Season }) {
  return <Browser season={season} filters={noFilters} />;
}

function Browser({ season, filters }: { season: Season; filters: MatchFilters }) {
  const t = useMessages("matches");
  const common = useMessages("common");
  const locale = useLocale();
  const city = useCity();
  const { data: all, error, busy, reload } = useLatest(season, async () => {
    return (await matchesApi.listMatches({ pageSize: 100 })).items;
  });
  const [view, setView] = useState<"list" | "calendar">("list");
  const [turnedTo, setTurnedTo] = useState<string | null>(null);
  const { list, hold } = useShuffle<HTMLDivElement>();

  if (all === null) {
    if (error) return <ErrorState error={error} onRetry={reload} busy={busy} />;
    return (
      <LoadingRegion label={common.ui.loading} className="grid gap-4">
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} turn={n} className="h-36 w-full rounded-card" />
        ))}
      </LoadingRegion>
    );
  }
  const matches = all.filter((match) => inCity(match.stadium.city, city));
  if (matches.length === 0) {
    if (city && all.length > 0) return <NoneInCity city={city} of="matches" />;
    return (
      <EmptyState icon={<CalendarIcon />} title={t.empty.noneTitle}>
        {t.empty.noneText}
      </EmptyState>
    );
  }

  // Replaces rather than adds: "back" leaves the page instead of undoing one choice at a time.
  const change = (next: Partial<MatchFilters>) => {
    hold();
    window.history.replaceState(null, "", window.location.pathname + filterSearch({ ...filters, ...next }));
  };

  const shown = applyFilters(matches, filters);
  const months = monthsOf(matches);
  const month = turnedTo ?? filters.day?.slice(0, 7) ?? filters.month ?? monthsOf(shown)[0] ?? months[0]!;
  const counts = new Map<string, number>();
  for (const match of applyFilters(matches, filters, ["day", "month"])) {
    counts.set(dayOf(match), (counts.get(dayOf(match)) ?? 0) + 1);
  }

  const options = (items: { slug: string; name: Localized }[]) =>
    [...new Map(items.map((item) => [item.slug, item.name[locale]]))]
      .sort(([, a], [, b]) => a.localeCompare(b, locale))
      .map(([slug, name]) => (
        <option key={slug} value={slug}>
          {name}
        </option>
      ));

  return (
    <div className="grid gap-2 md:gap-6 lg:grid-cols-[1fr_21rem] lg:items-start lg:gap-8 xl:grid-cols-[1fr_24rem]">
      <div className="@container grid gap-2.5 md:gap-4">
        {/* The columns follow the room there is, so that no team, competition or month is cut short.
            Each list names itself by its first choice: a phone shows no label above it. */}
        <form
          role="search"
          aria-label={t.filters.label}
          onSubmit={(event) => event.preventDefault()}
          className="grid gap-x-2 gap-y-2 md:gap-y-3 @min-[25.5rem]:grid-cols-[1.15fr_1fr] @min-[38.5rem]:grid-cols-[1fr_1.2fr_1fr] @min-[38.5rem]:gap-x-3"
        >
          <div className="@min-[25.5rem]:col-span-2 @min-[38.5rem]:col-span-1">
            <Select
              label={t.filters.team}
              hideLabel="phone"
              value={filters.team ?? ""}
              onChange={(event) => change({ team: event.target.value || null, day: null })}
            >
              <option value="">{t.filters.allTeams}</option>
              {options(matches.flatMap((match) => [match.home, match.away]))}
            </Select>
          </div>
          <Select
            label={t.filters.competition}
            hideLabel="phone"
            value={filters.competition ?? ""}
            onChange={(event) => change({ competition: event.target.value || null, day: null })}
          >
            <option value="">{t.filters.allCompetitions}</option>
            {options(matches.map((match) => match.competition))}
          </Select>
          <Select
            label={t.filters.month}
            hideLabel="phone"
            value={filters.month ?? ""}
            onChange={(event) => {
              setTurnedTo(null);
              change({ month: event.target.value || null, day: null });
            }}
          >
            <option value="">{t.filters.allMonths}</option>
            {months.map((value) => (
              <option key={value} value={value}>
                {formatDay(`${value}-01`, locale, "monthYear")}
              </option>
            ))}
          </Select>
        </form>
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted">
            {filters.day ? `${fill(t.filters.onDay, { date: formatDay(filters.day, locale) })}: ` : null}
            {plural(locale, shown.length, t.filters.count)}
            {city ? ` · ${city[locale]}` : null}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {hasFilters(filters) ? (
              <Button
                variant="ghost"
                size="sm"
                className="arrive"
                onClick={() => {
                  setTurnedTo(null);
                  change(noFilters);
                }}
              >
                {t.filters.clear}
              </Button>
            ) : null}
            <div className="lg:hidden">
              <Segmented
                label={t.view.label}
                value={view}
                onChange={setView}
                options={[
                  { value: "list", label: t.view.list, icon: <SeatIcon className="size-4" /> },
                  { value: "calendar", label: t.view.calendar, icon: <CalendarIcon className="size-4" /> },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      <aside className={cx(
          "lg:sticky lg:top-[calc(var(--mq-header-h)+1.5rem)] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block",
          view === "list" && "hidden",
        )}>
        <MonthCalendar
          month={month}
          range={[months[0]!, months.at(-1)!]}
          counts={counts}
          day={filters.day}
          timeZone={matches[0]!.stadium.timeZone}
          onMonth={setTurnedTo}
          onDay={(day) => {
            setTurnedTo(month);
            change({ day, month: day && filters.month && !day.startsWith(filters.month) ? null : filters.month });
          }}
        />
      </aside>

      <div ref={list} className="grid gap-6 md:gap-8">
        {shown.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon />}
            title={t.empty.title}
            action={
              <Button variant="secondary" onClick={() => change(noFilters)}>
                {t.filters.clear}
              </Button>
            }
          >
            {t.empty.text}
          </EmptyState>
        ) : (
          monthsOf(shown).map((key) => (
            <section key={key} aria-labelledby={`month-${key}`} className="grid gap-3">
              <h2 id={`month-${key}`} data-piece className="text-lg text-muted">
                {formatDay(`${key}-01`, locale, "monthYear")}
              </h2>
              <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1">
                {shown
                  .filter((match) => dayOf(match).startsWith(key))
                  .map((match) => (
                    <li key={match.id} data-piece>
                      <MatchCard match={match} />
                    </li>
                  ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
