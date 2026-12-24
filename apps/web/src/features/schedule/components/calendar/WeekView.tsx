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
import type { Calendar } from "./use-calendar";

type Props = {
  calendar: Calendar;
  byDay: ReadonlyMap<string, readonly ScheduleItem[]>;
  now: number;
  nextId?: string;
  /** The week's bookings are still on their way. */
  waiting: boolean;
};

/** Phones: a strip of the week, the chosen day in full and the rest of the week under it. */
export function WeekView(props: Props) {
  const { calendar, byDay, now, nextId, waiting } = props;
  const others = weekDates(calendar.date).filter(
    (day) => day !== calendar.date && (byDay.get(day)?.length ?? 0) > 0,
  );
  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:hidden">
        <WeekStrip {...props} />
        <DayAgenda
          date={calendar.date}
          items={byDay.get(calendar.date) ?? []}
          now={now}
          calendar={calendar}
          nextId={nextId}
          highlight
          waiting={waiting}
        />
        {others.map((day) => (
          <DayAgenda key={day} date={day} items={byDay.get(day) ?? []} now={now} calendar={calendar} nextId={nextId} />
        ))}
      </div>
      <WeekColumns {...props} />
    </>
  );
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

function WeekStrip({ calendar, byDay }: Props) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  const labelOf = useDayLabel(calendar);
  const days = weekDates(calendar.date);
  const page = useTurn<HTMLUListElement>(days[0] ?? null);
  return (
    <ul ref={page} aria-label={t.week} className="grid grid-cols-7 gap-1 sm:gap-2">
      {days.map((day) => {
        const items = byDay.get(day) ?? [];
        const summary = summarize(items);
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
                "grid min-h-16 w-full justify-items-center gap-0.5 rounded-seat border py-2 press",
                selected
                  ? "border-accent bg-accent-soft"
                  : "border-line-soft bg-surface hover:border-line hover:bg-surface-2",
              )}
            >
              <span className="text-xs text-muted">{tile.narrow}</span>
              <span
                className={cx(
                  "text-lg leading-tight font-bold tabular-nums",
                  day === calendar.today && "text-accent-text",
                )}
              >
                {tile.day}
              </span>
              <span aria-hidden="true" className="flex h-1.5 gap-1">
                {summary.matches > 0 ? <span className="arrive size-1.5 rounded-full bg-accent-hover" /> : null}
                {summary.pitches > 0 ? <span className="arrive size-1.5 rounded-full bg-pitch-text" /> : null}
                {summary.attention ? <span className="arrive size-1.5 rounded-full bg-warn" /> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Wide screens: the seven days side by side. */
function WeekColumns({ calendar, byDay, now, nextId }: Props) {
  const locale = useLocale();
  const labelOf = useDayLabel(calendar);
  const days = weekDates(calendar.date);
  const page = useTurn<HTMLUListElement>(days[0] ?? null);
  return (
    <ul ref={page} className="hidden min-h-96 grid-cols-7 overflow-hidden rounded-card border border-line-soft bg-surface lg:grid">
      {days.map((day) => {
        const items = byDay.get(day) ?? [];
        const isToday = day === calendar.today;
        const line = isToday ? nowIndex(items, now) : -1;
        const tile = dateTile(day, locale);
        return (
          <li key={day} data-day={day} className="grid min-w-0 content-start not-last:border-e not-last:border-line-soft">
            <button
              type="button"
              aria-pressed={day === calendar.date}
              aria-current={isToday ? "date" : undefined}
              aria-label={labelOf(day, items)}
              onClick={() => calendar.goTo(day)}
              className={cx(
                "flex items-center justify-center gap-2 border-b border-line-soft py-2.5 -outline-offset-2 press",
                day === calendar.date ? "bg-accent-soft" : "hover:bg-surface-2",
              )}
            >
              <span className="text-xs text-muted">{tile.weekday}</span>
              <span
                className={cx(
                  "grid size-8 place-items-center rounded-full font-bold tabular-nums",
                  isToday && "bg-accent text-accent-ink",
                )}
              >
                {formatNumber(Number(day.slice(8)), locale)}
              </span>
            </button>
            <ol className="grid gap-2 p-2">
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
