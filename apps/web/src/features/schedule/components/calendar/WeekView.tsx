"use client";

import { settle } from "@/components/motion/play";
import { useTurn } from "@/components/motion/use-motion";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { plural } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { nowIndex, summarize } from "../../domain/agenda";
import { PLACE_TIME_ZONE, weekDates } from "../../domain/dates";
import { dateTile, dayHeading } from "../../domain/labels";
import { AgendaItem, NowLine } from "./AgendaItem";
import { DayAgenda } from "./DayAgenda";
import { DayDots, dayLook } from "./MonthGrid";
import type { Calendar } from "./use-calendar";

type Props = {
  calendar: Calendar;
  byDay: ReadonlyMap<string, readonly ScheduleItem[]>;
  now: number;
  nextId?: string;
};

/** The other days of the week that have a booking, under the chosen one. */
export function OtherDays({ calendar, byDay, now, nextId }: Props) {
  return weekDates(calendar.date)
    .filter((day) => day !== calendar.date && byDay.has(day))
    .map((day) => (
      <DayAgenda key={day} date={day} items={byDay.get(day) ?? []} now={now} calendar={calendar} nextId={nextId} />
    ));
}

function useDayLabel(calendar: Calendar): (day: string, items: readonly ScheduleItem[]) => string {
  const locale = useLocale();
  const t = useMessages("schedule");
  return (day, items) =>
    [
      dayHeading(day, calendar.today, t.item.relative, locale),
      plural(locale, summarize(items).total, t.calendar.count),
    ].join(locale === "ar" ? "، " : ", ");
}

/** Up to tablets: the seven days as tiles, over the list of the chosen one. */
export function WeekStrip({ calendar, byDay }: Pick<Props, "calendar" | "byDay">) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  const labelOf = useDayLabel(calendar);
  const days = weekDates(calendar.date);
  const page = useTurn<HTMLUListElement>(days[0] ?? null);
  return (
    <ul ref={page} aria-label={t.week} className="grid grid-cols-7 gap-1 md:gap-2 lg:hidden">
      {days.map((day) => {
        const items = byDay.get(day) ?? [];
        const selected = day === calendar.date;
        const tile = dateTile(day, locale);
        return (
          <li key={day}>
            <button
              type="button"
              aria-pressed={selected}
              aria-current={day === calendar.today ? "date" : undefined}
              aria-label={labelOf(day, items)}
              onClick={(event) => {
                settle(event.currentTarget);
                calendar.goTo(day);
              }}
              className={cx(
                "grid min-h-14 w-full content-center justify-items-center gap-0.5 rounded-control py-1.5 press",
                dayLook({ selected, busy: items.length > 0, today: day === calendar.today }),
              )}
            >
              <span className={cx("text-xs font-normal", !selected && "text-muted")}>{tile.narrow}</span>
              <span className="text-lg leading-tight font-bold tabular-nums">{tile.day}</span>
              <DayDots items={items} selected={selected} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Wide screens: the seven days side by side. */
export function WeekColumns({ calendar, byDay, now, nextId }: Props) {
  const locale = useLocale();
  const labelOf = useDayLabel(calendar);
  const days = weekDates(calendar.date);
  const page = useTurn<HTMLUListElement>(days[0] ?? null);
  return (
    <ul ref={page} className="hidden min-h-96 grid-cols-7 gap-2 lg:grid">
      {days.map((day) => {
        const items = byDay.get(day) ?? [];
        const isToday = day === calendar.today;
        const line = isToday ? nowIndex(items, now) : -1;
        const tile = dateTile(day, locale);
        return (
          <li key={day} data-day={day} className="grid min-w-0 content-start gap-2">
            <button
              type="button"
              aria-pressed={day === calendar.date}
              aria-current={isToday ? "date" : undefined}
              aria-label={labelOf(day, items)}
              onClick={() => calendar.goTo(day)}
              className={cx(
                "flex min-h-12 items-center justify-center gap-2 rounded-control press",
                dayLook({ selected: day === calendar.date, busy: items.length > 0, today: isToday }),
              )}
            >
              <span className={cx("text-xs font-normal", day !== calendar.date && "text-muted")}>{tile.weekday}</span>
              <span className="text-lg font-bold tabular-nums">{formatNumber(Number(day.slice(8)), locale)}</span>
            </button>
            <ol className="grid gap-2">
              {items.map((item, index) => (
                <li key={item.id} className="grid gap-2">
                  {index === line ? <NowLine now={now} timeZone={item.timeZone} /> : null}
                  <AgendaItem item={item} now={now} calendar={calendar} countdown={item.id === nextId} compact />
                </li>
              ))}
              {line === items.length ? (
                <li>
                  <NowLine now={now} timeZone={PLACE_TIME_ZONE} />
                </li>
              ) : null}
            </ol>
          </li>
        );
      })}
    </ul>
  );
}
