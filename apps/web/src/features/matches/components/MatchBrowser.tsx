"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useShuffle } from "@/components/motion/use-motion";
import { NoneInCity } from "@/components/shell/none-in-city";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CalendarIcon, SearchIcon, SeatIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useCity } from "@/lib/city";
import { inCity } from "@/lib/city-of";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import { matchesApi, type MatchSummary } from "../api";
import { applyFilters, dayOf, filterSearch, hasFilters, monthsOf, noFilters, parseFilters, type MatchFilters } from "../domain/filters";
import { useLatest, type Snapshot } from "../use-latest";
import { MatchCard } from "./MatchCard";
import { MatchFilterBar } from "./MatchFilterBar";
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

/** The address follows the typing after this long: browsers refuse to have it changed with every letter. */
const typingPause = 300;

function Browser({ season, filters: inAddress }: { season: Season; filters: MatchFilters }) {
  const t = useMessages("matches");
  const common = useMessages("common");
  const locale = useLocale();
  const city = useCity();
  const { data: all, error, busy, reload } = useLatest(season, async () => {
    return (await matchesApi.listMatches({ pageSize: 100 })).items;
  });
  const [view, setView] = useState<"list" | "calendar">("list");
  const [turnedTo, setTurnedTo] = useState<string | null>(null);
  /** What is typed in the search, ahead of the address. `left`: the visitor is done typing. */
  const [typed, setTyped] = useState<{ text: string; left: boolean } | null>(null);
  // Let go of only once the address says the same: before that, the list would show every match for a moment.
  if (typed?.left && inAddress.q === (typed.text.trim() || null)) setTyped(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { list, hold } = useShuffle<HTMLDivElement>();

  // A pause that ends after leaving must not touch the next page's address.
  useEffect(() => () => clearTimeout(timer.current), []);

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

  const filters: MatchFilters = { ...inAddress, q: typed ? typed.text || null : inAddress.q };

  // Replaces rather than adds: "back" leaves the page instead of undoing one choice at a time.
  const change = (next: Partial<MatchFilters>) => {
    hold();
    clearTimeout(timer.current);
    window.history.replaceState(null, "", window.location.pathname + filterSearch({ ...filters, ...next }));
  };
  const type = (q: string) => {
    hold();
    setTyped({ text: q, left: false });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => change({ q, day: null }), typingPause);
  };
  const clear = () => {
    setTyped(null);
    setTurnedTo(null);
    change(noFilters);
  };

  const shown = applyFilters(matches, filters);
  const months = monthsOf(matches);
  const month = turnedTo ?? filters.day?.slice(0, 7) ?? filters.month ?? monthsOf(shown)[0] ?? months[0]!;
  const counts = new Map<string, number>();
  for (const match of applyFilters(matches, filters, ["day", "month"])) {
    counts.set(dayOf(match), (counts.get(dayOf(match)) ?? 0) + 1);
  }

  return (
    <div className="grid gap-2 md:gap-6 lg:grid-cols-[1fr_21rem] lg:items-start lg:gap-8 xl:grid-cols-[1fr_24rem]">
      <div className="grid grid-cols-1 gap-2 md:gap-3">
        <MatchFilterBar
          matches={matches}
          months={months}
          filters={filters}
          found={shown.length}
          onType={type}
          onTyped={() => {
            if (!typed || typed.left) return;
            change({ day: null });
            setTyped({ ...typed, left: true });
          }}
          onChange={(next) => {
            if ("month" in next) setTurnedTo(null);
            change(next);
          }}
        />
        <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1.5 md:min-h-11 md:gap-x-3">
          <p role="status" className="text-sm text-muted">
            {filters.day ? `${fill(t.filters.onDay, { date: formatDay(filters.day, locale) })}: ` : null}
            {plural(locale, shown.length, t.filters.count)}
            {city ? ` · ${city[locale]}` : null}
          </p>
          {hasFilters(filters) ? (
            <Button variant="ghost" size="sm" className="arrive px-2!" onClick={clear}>
              {t.filters.clear}
            </Button>
          ) : null}
          <div className="ms-auto lg:hidden">
            <Segmented
              label={t.view.label}
              value={view}
              onChange={setView}
              options={[
                { value: "list", label: t.view.list, icon: <SeatIcon className="size-4 max-md:hidden" /> },
                { value: "calendar", label: t.view.calendar, icon: <CalendarIcon className="size-4 max-md:hidden" /> },
              ]}
            />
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

      <div ref={list} className="grid gap-5 md:gap-8">
        {shown.length === 0 ? (
          <EmptyState
            icon={<SearchIcon />}
            title={t.empty.title}
            action={
              <Button variant="secondary" onClick={clear}>
                {t.empty.showAll}
              </Button>
            }
          >
            {t.empty.text}
          </EmptyState>
        ) : (
          monthsOf(shown).map((key) => (
            <section key={key} aria-labelledby={`month-${key}`} className="grid gap-2 md:gap-3">
              <h2 id={`month-${key}`} data-piece className="text-lg text-muted">
                {formatDay(`${key}-01`, locale, "monthYear")}
              </h2>
              <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 xl:gap-4">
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
