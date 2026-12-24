"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { settle } from "@/components/motion/play";
import { useTurn } from "@/components/motion/use-motion";
import { AlertIcon } from "@/components/ui/icons";
import { pick } from "@/i18n";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { phaseOf, summarize } from "../../domain/agenda";
import { addDays, addMonths, monthGrid, monthOf, weekDates, type MonthCell } from "../../domain/dates";
import { dayHeading, monthTitle, startTime, weekdayNames } from "../../domain/labels";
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

/** A month of whole weeks: dots and counts on phones, previews of the bookings from tablets up. */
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
      className="overflow-hidden rounded-card border border-line-soft bg-surface"
    >
      <div role="row" className="grid grid-cols-7 border-b border-line-soft">
        {weekdayNames(locale).map((name) => (
          <span
            key={name.long}
            role="columnheader"
            aria-label={name.long}
            className="truncate py-2 text-center text-xs text-muted"
          >
            <span className="md:hidden">{name.narrow}</span>
            <span className="hidden md:inline">{name.long}</span>
          </span>
        ))}
      </div>
      <div ref={page} role="rowgroup">
        {monthGrid(calendar.date).map((week) => (
          <div key={week[0]?.date} role="row" className="grid grid-cols-7 not-last:border-b not-last:border-line-soft">
            {week.map((cell) => (
              <DayCell key={cell.date} cell={cell} items={byDay.get(cell.date) ?? []} calendar={calendar} now={now} />
            ))}
          </div>
        ))}
      </div>
    </div>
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
    <div
      role="gridcell"
      aria-selected={selected}
      className={cx(
        "relative min-h-14 min-w-0 not-last:border-e not-last:border-line-soft md:min-h-28",
        !cell.inMonth && "bg-bg-raised",
      )}
    >
      <button
        type="button"
        data-date={cell.date}
        tabIndex={selected ? 0 : -1}
        aria-label={label}
        aria-current={isToday ? "date" : undefined}
        onClick={(event) => {
          settle(event.currentTarget.firstElementChild);
          calendar.goTo(cell.date);
        }}
        className={cx(
          "absolute inset-0 flex flex-col items-center gap-1 pt-1.5 -outline-offset-2 press md:items-start md:p-1.5",
          selected ? "bg-accent-soft" : "hover:bg-surface-2",
        )}
      >
        <span
          className={cx(
            "grid size-7 place-items-center rounded-full text-sm tabular-nums",
            isToday ? "bg-accent font-bold text-accent-ink" : cell.inMonth ? "text-text" : "text-subtle",
            selected && !isToday && "font-bold text-accent-text",
          )}
        >
          {formatNumber(Number(cell.date.slice(8)), locale)}
        </span>
        <span aria-hidden="true" className="flex items-center gap-1 md:hidden">
          {summary.matches > 0 ? <span className="arrive size-1.5 rounded-full bg-accent-hover" /> : null}
          {summary.pitches > 0 ? <span className="arrive size-1.5 rounded-full bg-pitch-text" /> : null}
          {summary.attention ? <span className="arrive size-1.5 rounded-full bg-warn" /> : null}
          {summary.total > 1 ? (
            <span className="text-xs leading-none font-bold text-muted">{formatNumber(summary.total, locale)}</span>
          ) : null}
        </span>
      </button>
      {items.length > 0 ? (
        // A shortcut for the mouse: keyboard and screen readers have the same items in the day's list.
        <div aria-hidden="true" className="arrive pointer-events-none relative hidden gap-1 px-1.5 pt-10 pb-1.5 md:grid">
          {shown.map((item) => (
            <Preview key={item.id} item={item} calendar={calendar} now={now} />
          ))}
          {hidden > 0 ? (
            <span className="px-1 text-xs text-muted">{fill(t.calendar.more, { n: formatNumber(hidden, locale) })}</span>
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
      onClick={(event) => calendar.open(event, item)}
      className={cx(
        "pointer-events-auto grid min-w-0 rounded-xs border px-1.5 py-0.5 text-xs press hover:border-current",
        phase === "void"
          ? "border-transparent text-subtle line-through"
          : pending
            ? "border-dashed border-warn-line bg-warn-soft text-warn"
            : item.kind === "match"
              ? "border-transparent bg-accent-soft text-accent-text"
              : "border-transparent bg-pitch-soft text-pitch-text",
        phase === "ended" && "opacity-60",
      )}
    >
      <span className="flex items-center gap-1 font-bold whitespace-nowrap tabular-nums">
        {startTime(item, locale)}
        {item.notice ? <AlertIcon className="size-3 text-warn" /> : null}
      </span>
      <span className="truncate">{pick(item.title, locale)}</span>
    </a>
  );
}
