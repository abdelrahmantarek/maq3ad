"use client";

import { useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { CalendarIcon, ChevronEndIcon, ChevronStartIcon } from "@/components/ui/icons";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { SessionGate } from "@/features/auth/components/SessionGate";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { dayOf, groupByDay, neverConfirmed } from "../../domain/agenda";
import { timeLeftText } from "../../domain/countdown";
import { PLACE_TIME_ZONE, addDays, addMonths, localParts, monthGrid, monthOf, weekDates } from "../../domain/dates";
import { monthTitle, weekTitle } from "../../domain/labels";
import { useFrom, useNextItem, useRange } from "../../lib/queries";
import { useMinute } from "../../lib/use-minute";
import { CalendarFileButton } from "../AddToCalendar";
import { CalendarFeed } from "../CalendarFeed";
import { Fold } from "../Fold";
import { NothingBooked } from "../NothingBooked";
import { DayAgenda } from "./DayAgenda";
import { ItemPanel } from "./ItemPanel";
import { MonthGrid } from "./MonthGrid";
import { useCalendar, type Calendar } from "./use-calendar";
import { OtherDays, WeekColumns, WeekStrip } from "./WeekView";

const PAGE_SIZE = 20;
/** The calendar, and beside it on wide screens the list of the chosen day. */
const beside = "grid grid-cols-1 items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]";

export function CalendarSkeleton() {
  const label = useMessages("schedule").calendar.loading;
  return (
    <LoadingRegion label={label} className={beside}>
      <Skeleton className="h-74 rounded-card md:h-160" />
      <Skeleton turn={1} className="h-24 rounded-card" />
    </LoadingRegion>
  );
}

/** The month is there for everybody and from the start; only what is in it waits for an answer. */
export function CalendarView() {
  const now = useMinute();
  if (now === null) return <CalendarSkeleton />;
  return (
    <SessionGate loading={<CalendarBoard now={now} who="unknown" />} none={<CalendarBoard now={now} who="nobody" />}>
      <CalendarBoard now={now} who="visitor" />
    </SessionGate>
  );
}

/** The days a view draws. The list has no end and loads its own pages. */
function daysOf({ view, date }: Calendar): { from: string; to: string } | null {
  if (view === "list") return null;
  const days = view === "week" ? weekDates(date) : monthGrid(date).flat().map((cell) => cell.date);
  return { from: days[0] ?? date, to: days.at(-1) ?? date };
}

function CalendarBoard({ now, who }: { now: number; /** Nobody has anything booked, and nothing to ask the server. */ who: "unknown" | "nobody" | "visitor" }) {
  const t = useMessages("schedule");
  const calendar = useCalendar(localParts(now, PLACE_TIME_ZONE).date);
  const [pages, setPages] = useState(1);
  const span = daysOf(calendar);
  const range = useRange(span?.from ?? null, span?.to ?? null);
  const list = useFrom(span ? null : calendar.date, pages, PAGE_SIZE);
  const nearest = useNextItem();
  const next = nearest.data?.item ?? undefined;
  const source = span ? range : list;
  const items = (span ? range.data : list.data?.items) ?? [];
  // A hold nobody confirmed was never an appointment; "My bookings" keeps its record.
  const days = groupByDay(items.filter((item) => !neverConfirmed(item)));
  const more = (list.data?.total ?? 0) > pages * PAGE_SIZE;
  const byDay = new Map(days.map((day) => [day.date, day.items]));
  const opened = calendar.item;
  const waiting = who !== "nobody" && source.data === undefined;
  const nothing = who === "nobody" || (!waiting && days.length === 0 && nearest.data?.item === null);
  const nextElsewhere = next !== undefined && dayOf(next) !== calendar.date;
  const month = calendar.view === "month";
  const views = { calendar, byDay, now, nextId: next?.id };

  return (
    <div className="grid grid-cols-1 gap-4 md:gap-8">
      <div aria-busy={source.loading || undefined}>
        {waiting && source.error !== undefined ? (
          <ErrorState error={source.error} onRetry={source.reload} busy={source.loading} />
        ) : span ? (
          <div className={month ? beside : "grid grid-cols-1 gap-4 md:gap-6"}>
            <Card className="grid grid-cols-1 gap-2 md:gap-4">
              <Toolbar calendar={calendar} />
              {month ? (
                <MonthGrid calendar={calendar} byDay={byDay} now={now} />
              ) : (
                <>
                  <WeekStrip {...views} />
                  <WeekColumns {...views} />
                </>
              )}
            </Card>
            {nothing ? (
              <NothingBooked inCalendar />
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {nextElsewhere ? <NextJump item={next} now={now} calendar={calendar} /> : null}
                {/* The columns of a wide screen show every day of the week already. */}
                <div className={cx("grid grid-cols-1 gap-4 md:gap-6", !month && "lg:hidden")}>
                  <DayAgenda
                    date={calendar.date}
                    items={byDay.get(calendar.date) ?? []}
                    now={now}
                    calendar={calendar}
                    nextId={next?.id}
                    waiting={waiting}
                    hint={month && days.length > 0 ? t.calendar.greenDays : undefined}
                  />
                  {month ? null : <OtherDays {...views} />}
                </div>
                {waiting ? null : <Zone />}
              </div>
            )}
          </div>
        ) : waiting ? (
          <Skeleton className="h-96 rounded-card" />
        ) : days.length === 0 && !more ? (
          <NothingBooked inCalendar />
        ) : (
          <div className="arrive grid max-w-prose grid-cols-1 gap-5 md:gap-8">
            <h2 className="sr-only">{t.calendar.listTitle}</h2>
            {days.map((day) => (
              <DayAgenda key={day.date} {...day} now={now} calendar={calendar} nextId={next?.id} />
            ))}
            {more ? <ShowMore busy={list.loading} onClick={() => setPages(pages + 1)} /> : null}
            <Zone />
          </div>
        )}
      </div>
      {who === "visitor" ? <Sync /> : null}
      <ItemPanel
        open={opened !== null}
        item={items.find((item) => item.id === opened?.id && item.kind === opened.kind)}
        loading={waiting && source.error === undefined}
        now={now}
        onClose={calendar.close}
      />
    </div>
  );
}

function Zone() {
  return <p className="text-xs text-muted">{useMessages("schedule").calendar.zone}</p>;
}

function ShowMore({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const t = useMessages("schedule").bookings;
  return (
    <Button variant="secondary" className="justify-self-start" busy={busy} onClick={onClick}>
      {t.more}
    </Button>
  );
}

/** Which month or week this is, and the ways to the ones around it. */
function Toolbar({ calendar }: { calendar: Calendar }) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  const { date, today } = calendar;
  const view = calendar.view === "week" ? "week" : "month";
  const step = (direction: 1 | -1) =>
    calendar.goTo(view === "week" ? addDays(date, 7 * direction) : addMonths(date, direction));
  const atToday = view === "month" ? monthOf(date) === monthOf(today) && date === today : date === today;
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 aria-live="polite" className="min-w-0 text-xl text-green md:text-2xl">
        {view === "month" ? monthTitle(date, locale) : weekTitle(date, locale)}
      </h2>
      <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
        {atToday ? null : (
          <Button variant="ghost" size="sm" className="arrive" onClick={() => calendar.goTo(today)}>
            {t.today}
          </Button>
        )}
        <Arrow label={t.previous[view]} icon={<ChevronStartIcon />} onPress={() => step(-1)} />
        <Arrow label={t.following[view]} icon={<ChevronEndIcon />} onPress={() => step(1)} />
      </div>
    </div>
  );
}

/** Drawn smaller than it can be touched on a phone. */
function Arrow({ label, icon, onPress }: { label: string; icon: ReactNode; onPress: () => void }) {
  return (
    <IconButton
      variant="secondary"
      label={label}
      icon={icon}
      onClick={onPress}
      className="relative after:absolute after:-inset-1 max-md:size-9 md:after:hidden"
    />
  );
}

/** The nearest booking is on another day: how long until it, and one press goes there. */
function NextJump({ item, now, calendar }: { item: ScheduleItem; now: number; calendar: Calendar }) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const date = dayOf(item);
  const left = timeLeftText(Date.parse(item.startsAt), now, t.units, locale);
  return (
    <button
      type="button"
      onClick={() => calendar.goTo(date)}
      className="arrive relative flex items-center gap-3 rounded-card border border-line-strong bg-accent-soft px-3 py-2.5 text-start press-card md:px-4 md:py-3"
    >
      <span className="grid min-w-0 flex-1 text-sm">
        {fill(t.calendar.jumpNext, { date: formatDay(date, locale) })}
        {left ? <span className="font-bold text-green">{fill(t.item.startsIn, { time: left })}</span> : null}
      </span>
      <ChevronEndIcon className="size-4 text-green" />
    </button>
  );
}

function Sync() {
  const t = useMessages("schedule");
  return (
    <Fold
      id="calendar-sync"
      icon={<CalendarIcon />}
      title={t.calendar.sync}
      hint={t.calendar.syncBody}
      className="rounded-card border border-line bg-surface shadow-raised"
    >
      <div className="grid grid-cols-1 items-start gap-4 border-t border-dashed border-line pt-4 lg:grid-cols-2 lg:gap-8">
        <section className="grid gap-2.5">
          <h3 className="text-lg">{t.export.addAll}</h3>
          <p className="text-sm text-muted">{t.export.fileHint}</p>
          <div>
            <CalendarFileButton label={t.export.file} />
          </div>
        </section>
        <section className="grid gap-2.5">
          <h3 className="text-lg">{t.feed.title}</h3>
          <CalendarFeed />
        </section>
      </div>
    </Fold>
  );
}
