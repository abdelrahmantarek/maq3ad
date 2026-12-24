"use client";

import { Fragment } from "react";
import { useTurn } from "@/components/motion/use-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { plural } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { nowIndex, summarize } from "../../domain/agenda";
import { PLACE_TIME_ZONE } from "../../domain/dates";
import { dayHeading } from "../../domain/labels";
import { AgendaItem, NowLine } from "./AgendaItem";
import type { Calendar } from "./use-calendar";

/** The bookings of one day in order, with the "now" line when the day is today. */
export function DayAgenda({
  date,
  items,
  now,
  calendar,
  nextId,
  highlight = false,
  waiting = false,
}: {
  date: string;
  items: readonly ScheduleItem[];
  now: number;
  calendar: Calendar;
  /** The visitor's nearest booking gets its time left. */
  nextId?: string;
  highlight?: boolean;
  /** Its bookings are still on their way: a day is only called empty once that is known. */
  waiting?: boolean;
}) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const isToday = date === calendar.today;
  const line = isToday ? nowIndex(items, now) : -1;
  const count = summarize(items).total;
  const heading = dayHeading(date, calendar.today, t.item.relative, locale);
  const page = useTurn<HTMLDivElement>(date);
  return (
    <section
      data-day={date}
      aria-label={heading}
      className={highlight ? "rounded-card border border-line bg-surface p-3 sm:p-4" : undefined}
    >
      <div ref={page} className="grid grid-cols-1 content-start gap-3">
        <header className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className={cx("text-lg", isToday && "text-accent-text")}>{heading}</h3>
          {count > 0 ? <p className="text-xs text-muted">{plural(locale, count, t.calendar.count)}</p> : null}
        </header>
        {items.length === 0 ? (
          <div className="grid gap-3">
            {isToday ? <NowLine now={now} timeZone={PLACE_TIME_ZONE} /> : null}
            {waiting ? <Skeleton className="h-5 w-40" /> : <p className="arrive text-sm text-muted">{t.calendar.dayEmpty}</p>}
          </div>
        ) : (
          <ol className="grid gap-2.5">
            {items.map((item, index) => (
              <Fragment key={item.id}>
                {index === line ? (
                  <li>
                    <NowLine now={now} timeZone={item.timeZone} />
                  </li>
                ) : null}
                <li>
                  <AgendaItem item={item} now={now} calendar={calendar} countdown={item.id === nextId} />
                </li>
              </Fragment>
            ))}
            {line === items.length ? (
              <li>
                <NowLine now={now} timeZone={PLACE_TIME_ZONE} />
              </li>
            ) : null}
          </ol>
        )}
      </div>
    </section>
  );
}
