"use client";

import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { ArrowEndIcon, ArrowStartIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { SessionGate } from "@/features/auth/components/SessionGate";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { dayOf, groupByDay, neverConfirmed } from "../../domain/agenda";
import { PLACE_TIME_ZONE, addDays, addMonths, localParts, monthGrid, monthOf, weekDates } from "../../domain/dates";
import { monthTitle, weekTitle } from "../../domain/labels";
import { useFrom, useNextItem, useRange } from "../../lib/queries";
import { useMinute } from "../../lib/use-minute";
import { CalendarFileButton } from "../AddToCalendar";
import { CalendarFeed } from "../CalendarFeed";
import { NothingBooked } from "../NothingBooked";
import { DayAgenda } from "./DayAgenda";
import { ItemPanel } from "./ItemPanel";
import { MonthGrid } from "./MonthGrid";
import { useCalendar, type Calendar } from "./use-calendar";
import { WeekView } from "./WeekView";

const PAGE_SIZE = 20;

export function CalendarSkeleton() {
  const label = useMessages("schedule").calendar.loading;
  return (
    <LoadingRegion label={label} className="grid gap-5">
      <div className="flex justify-between gap-4">
        <Skeleton className="h-11 w-44" />
        <Skeleton className="h-11 w-36" />
      </div>
      <Skeleton turn={1} className="h-96 rounded-card md:h-160" />
    </LoadingRegion>
  );
}

export function CalendarView() {
  const now = useMinute();
  if (now === null) return <CalendarSkeleton />;
  return (
    <SessionGate loading={<CalendarSkeleton />} none={<NothingBooked page="/calendar" />}>
      <CalendarBoard now={now} />
    </SessionGate>
  );
}

/** The days a view draws. The list has no end and loads its own pages. */
function daysOf({ view, date }: Calendar): { from: string; to: string } | null {
  if (view === "list") return null;
  const days = view === "week" ? weekDates(date) : monthGrid(date).flat().map((cell) => cell.date);
  return { from: days[0] ?? date, to: days.at(-1) ?? date };
}

function CalendarBoard({ now }: { now: number }) {
  const t = useMessages("schedule").calendar;
  const calendar = useCalendar(localParts(now, PLACE_TIME_ZONE).date);
  const [pages, setPages] = useState(1);
  const span = daysOf(calendar);
  const range = useRange(span?.from ?? null, span?.to ?? null);
  const list = useFrom(span ? null : calendar.date, pages, PAGE_SIZE);
  const next = useNextItem().data?.item ?? undefined;
  const source = span ? range : list;
  const items = (span ? range.data : list.data?.items) ?? [];
  // A hold nobody confirmed was never an appointment; "My bookings" keeps its record.
  const days = groupByDay(items.filter((item) => !neverConfirmed(item)));
  const more = (list.data?.total ?? 0) > pages * PAGE_SIZE;
  const byDay = new Map(days.map((day) => [day.date, day.items]));
  const opened = calendar.item;
  const nextOutside = next !== undefined && span !== null && (dayOf(next) < span.from || dayOf(next) > span.to);

  return (
    <div className="grid grid-cols-1 gap-8 md:gap-10">
      <div className="grid grid-cols-1 gap-4" aria-busy={source.loading || undefined}>
        <Toolbar calendar={calendar} />
        {nextOutside ? <NextJump date={dayOf(next)} calendar={calendar} /> : null}
        {source.data === undefined && source.error !== undefined ? (
          <ErrorState error={source.error} onRetry={source.reload} busy={source.loading} />
        ) : calendar.view === "month" ? (
          <div className="arrive grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <MonthGrid calendar={calendar} byDay={byDay} now={now} />
            <DayAgenda
              date={calendar.date}
              items={byDay.get(calendar.date) ?? []}
              now={now}
              calendar={calendar}
              nextId={next?.id}
              highlight
              waiting={range.data === undefined}
            />
          </div>
        ) : calendar.view === "week" ? (
          <div className="arrive">
            <WeekView calendar={calendar} byDay={byDay} now={now} nextId={next?.id} waiting={range.data === undefined} />
          </div>
        ) : list.data === undefined ? (
          <Skeleton className="h-96 rounded-card" />
        ) : days.length === 0 && !more ? (
          <NothingBooked page="/calendar" />
        ) : (
          <div className="arrive grid max-w-prose grid-cols-1 gap-8">
            {days.map((day) => (
              <DayAgenda key={day.date} {...day} now={now} calendar={calendar} nextId={next?.id} />
            ))}
            {more ? (
              <ShowMore busy={list.loading} onClick={() => setPages(pages + 1)} />
            ) : null}
          </div>
        )}
      </div>
      <Section title={t.sync} intro={t.syncBody} className="border-t border-line-soft pt-8">
        <SyncCards />
      </Section>
      <ItemPanel
        open={opened !== null}
        item={items.find((item) => item.id === opened?.id && item.kind === opened.kind)}
        loading={source.data === undefined && source.error === undefined}
        now={now}
        onClose={calendar.close}
      />
    </div>
  );
}

function ShowMore({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const t = useMessages("schedule").bookings;
  return (
    <Button variant="secondary" className="justify-self-start" busy={busy} onClick={onClick}>
      {t.more}
    </Button>
  );
}

function Toolbar({ calendar }: { calendar: Calendar }) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  const { view, date, today } = calendar;
  const title = view === "month" ? monthTitle(date, locale) : view === "week" ? weekTitle(date, locale) : t.listTitle;
  const step = (direction: 1 | -1) =>
    calendar.goTo(view === "week" ? addDays(date, 7 * direction) : addMonths(date, direction));
  const atToday = view === "month" ? monthOf(date) === monthOf(today) && date === today : date === today;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 items-center gap-1">
        {view === "list" ? null : (
          <>
            <IconButton label={t.previous[view]} icon={<ArrowStartIcon />} onClick={() => step(-1)} />
            <IconButton label={t.following[view]} icon={<ArrowEndIcon />} onClick={() => step(1)} />
          </>
        )}
        <h2 aria-live="polite" className={cx("min-w-0 text-xl md:text-2xl", view !== "list" && "px-1")}>
          {title}
        </h2>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2.5 max-sm:basis-full">
        <Segmented
          label={t.views.label}
          value={view}
          onChange={calendar.show}
          options={[
            { value: "month", label: t.views.month },
            { value: "week", label: t.views.week },
            { value: "list", label: t.views.list },
          ]}
        />
        <Button
          variant="secondary"
          disabled={atToday}
          // On a phone a dead button would take a row of its own.
          className={cx(atToday && "max-sm:hidden")}
          onClick={() => calendar.goTo(today)}
        >
          {t.today}
        </Button>
      </div>
    </div>
  );
}

/** Nothing in view, but something is coming: one press goes there. */
function NextJump({ date, calendar }: { date: string; calendar: Calendar }) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  return (
    <button type="button" className="link min-h-11 justify-self-start text-start text-sm" onClick={() => calendar.goTo(date)}>
      {fill(t.jumpNext, { date: formatDay(date, locale) })}
    </button>
  );
}

function SyncCards() {
  const t = useMessages("schedule");
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <Card as="section" className="grid gap-3">
        <h3 className="text-lg">{t.export.addAll}</h3>
        <p className="text-sm text-muted">{t.export.fileHint}</p>
        <div>
          <CalendarFileButton label={t.export.file} />
        </div>
      </Card>
      <Card as="section" className="grid gap-3">
        <h3 className="text-lg">{t.feed.title}</h3>
        <CalendarFeed />
      </Card>
    </div>
  );
}
