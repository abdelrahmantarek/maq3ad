"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { settle } from "@/components/motion/play";
import { useTurn } from "@/components/motion/use-motion";
import { AlertIcon } from "@/components/ui/icons";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { phaseOf, summarize } from "../../domain/agenda";
import { addDays, addMonths, monthGrid, monthOf, weekDates, type MonthCell } from "../../domain/dates";
import { dayHeading, monthTitle, startTime, weekdayNames } from "../../domain/labels";
import { textOf } from "../../domain/names";
import { Emblem } from "../item-parts";
import type { Calendar } from "./use-calendar";

const PREVIEWS = 2;

/** The day a key moves to, or `null` when the key is not ours. "Forward" follows the reading direction. */
function dayAfterKey(key: string, date: string, rtl: boolean): string | null {
  switch (key) {
    case "ArrowRight":
      return addDays(date, rtl ? -1 : 1);
    case "ArrowLeft":
      return addDays(date, rtl ? 1 : -1);
    case "ArrowDown":
      return addDays(date, 7);
    case "ArrowUp":
      return addDays(date, -7);
    case "Home":
      return weekDates(date)[0] ?? date;
    case "End":
      return weekDates(date)[6] ?? date;
    case "PageDown":
      return addMonths(date, 1);
    case "PageUp":
      return addMonths(date, -1);
    default:
      return null;
  }
}

/** A month of day tiles: those with a booking are mint, with dots on phones and the bookings themselves from tablets up. */
export function MonthGrid({
  calendar,
  byDay,
  now,
}: {
  calendar: Calendar;
  byDay: ReadonlyMap<string, readonly ScheduleItem[]>;
  now: number;
}) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  const grid = useRef<HTMLDivElement>(null);
  const followFocus = useRef(false);

  // After a key moved the day, the focus goes with it, also into a month not drawn before.
  useEffect(() => {
    if (!followFocus.current) return;
    followFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${calendar.date}"]`)?.focus();
  }, [calendar.date]);

  const page = useTurn<HTMLDivElement>(monthOf(calendar.date));

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const target = dayAfterKey(event.key, calendar.date, rtl);
    if (!target) return;
    event.preventDefault();
    followFocus.current = true;
    calendar.goTo(target);
  }

  return (
    <div
      ref={grid}
      role="grid"
      aria-label={fill(t.grid, { month: monthTitle(calendar.date, locale) })}
      onKeyDown={onKeyDown}
      className="grid gap-1 md:gap-1.5"
    >
      <div role="row" className="grid grid-cols-7 gap-1 md:gap-1.5">
        {weekdayNames(locale).map((name) => (
          <span key={name.long} role="columnheader" aria-label={name.long} className="truncate text-center text-xs text-muted">
            <span className="md:hidden">{name.narrow}</span>
            <span className="hidden md:inline">{name.long}</span>
          </span>
        ))}
      </div>
      <div ref={page} role="rowgroup" className="grid gap-1 md:gap-1.5">
        {monthGrid(calendar.date).map((week) => (
          <div key={week[0]?.date} role="row" className="grid grid-cols-7 gap-1 md:gap-1.5">
            {week.map((cell) =>
              cell.inMonth ? (
                <DayCell key={cell.date} cell={cell} items={byDay.get(cell.date) ?? []} calendar={calendar} now={now} />
              ) : (
                <div key={cell.date} role="gridcell" />
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** One dot for each booking of the day, three at most, and one of its own for a change to look at. */
export function DayDots({ items, selected, className }: { items: readonly ScheduleItem[]; selected: boolean; className?: string }) {
  const { total, attention } = summarize(items);
  const dot = "arrive size-1.5 rounded-full";
  return (
    <span aria-hidden="true" className={cx("flex h-1.5 items-center gap-0.75", className)}>
      {Array.from({ length: Math.min(total, 3) }, (_, index) => (
        <span key={index} className={cx(dot, selected ? "bg-green-ink" : "bg-green")} />
      ))}
      {attention ? <span className={cx(dot, "bg-warn-bright")} /> : null}
    </span>
  );
}

/** The colours of a day's tile, in the month and in the strip of a week. */
export function dayLook({ selected, busy, today }: { selected: boolean; busy: boolean; today: boolean }): string {
  return cx(
    "border-[1.5px]",
    selected
      ? "border-green bg-green text-green-ink"
      : cx(
          busy ? "border-accent-line bg-accent-soft font-bold text-green" : "text-text hover:bg-surface-2",
          !busy && (today ? "border-green" : "border-transparent"),
          today && busy && "border-green",
        ),
  );
}

function DayCell({
  cell,
  items,
  calendar,
  now,
}: {
  cell: MonthCell;
  items: readonly ScheduleItem[];
  calendar: Calendar;
  now: number;
}) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const selected = cell.date === calendar.date;
  const isToday = cell.date === calendar.today;
  const summary = summarize(items);
  const busy = summary.total > 0 || summary.attention;
  const label = [
    dayHeading(cell.date, calendar.today, t.item.relative, locale),
    plural(locale, summary.total, t.calendar.count),
    summary.attention ? t.calendar.attention : "",
  ]
    .filter(Boolean)
    .join(locale === "ar" ? "، " : ", ");
  const shown = items.slice(0, items.length > PREVIEWS + 1 ? PREVIEWS : PREVIEWS + 1);
  const hidden = items.length - shown.length;

  return (
    <div role="gridcell" aria-selected={selected} data-has={busy ? "" : undefined} className="relative min-h-10 min-w-0 md:min-h-26">
      <button
        type="button"
        data-date={cell.date}
        tabIndex={selected ? 0 : -1}
        aria-label={label}
        aria-current={isToday ? "date" : undefined}
        onClick={(event) => {
          settle(event.currentTarget);
          calendar.goTo(cell.date);
        }}
        className={cx(
          "absolute inset-0 grid content-center justify-items-center rounded-control press after:absolute after:-inset-0.5",
          "md:content-start md:justify-items-start md:p-2 md:after:hidden",
          dayLook({ selected, busy, today: isToday }),
        )}
      >
        <span className="text-base leading-tight tabular-nums md:text-lg">{formatNumber(Number(cell.date.slice(8)), locale)}</span>
        <DayDots items={items} selected={selected} className="md:hidden" />
      </button>
      {items.length > 0 ? (
        // A shortcut for the mouse: keyboard and screen readers have the same items in the day's list.
        <div aria-hidden="true" className="arrive pointer-events-none relative hidden gap-1 p-1.5 pt-9 md:grid">
          {shown.map((item) => (
            <Preview key={item.id} item={item} calendar={calendar} now={now} />
          ))}
          {hidden > 0 ? (
            <span className={cx("px-1 text-xs", selected ? "text-green-ink" : "text-muted")}>
              {fill(t.calendar.more, { n: formatNumber(hidden, locale) })}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Preview({ item, calendar, now }: { item: ScheduleItem; calendar: Calendar; now: number }) {
  const locale = useLocale();
  const phase = phaseOf(item, now);
  const pending = item.status === "held" || item.status === "pendingPayment";
  return (
    <a
      href={calendar.hrefOf(item)}
      tabIndex={-1}
      title={textOf(item.title, locale)}
      onClick={(event) => calendar.open(event, item)}
      className={cx(
        "pointer-events-auto flex min-w-0 flex-wrap items-center gap-x-1.5 rounded-xs border px-1.5 py-1 text-xs font-bold press hover:border-current",
        pending ? "border-dashed border-warn-line bg-warn-soft text-warn" : "border-line bg-surface text-green",
        phase === "void" && "text-muted! line-through",
        phase === "ended" && "text-muted!",
      )}
    >
      <Emblem item={item} size="sm" muted={phase === "ended" || phase === "void"} />
      <span className="whitespace-nowrap tabular-nums">{startTime(item, locale)}</span>
      {item.notice ? <AlertIcon className="size-3.5 text-warn" /> : null}
    </a>
  );
}
