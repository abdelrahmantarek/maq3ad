"use client";

import { useEffect, useId, useRef } from "react";
import { settle } from "@/components/motion/play";
import { formatLocale } from "@/i18n/config";
import { Skeleton } from "@/components/ui/skeleton";
import { cx } from "@/lib/cx";
import { formatDay, formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import type { AvailabilityDay } from "../api";
import { dayState, startsWeek } from "../domain/days";
import { monthName, weekdayName } from "../domain/hours";

/* Narrow places scroll the days sideways; with room for seven, all fourteen show in two rows. */
const strip =
  "relative -mx-[var(--mq-gutter)] flex snap-x scroll-px-[var(--mq-gutter)] gap-2 overflow-x-auto px-[var(--mq-gutter)] py-1 " +
  "scroll-smooth motion-reduce:scroll-auto [scrollbar-width:none] " +
  "md:-mx-1 md:scroll-px-1 md:px-1 @min-[33rem]:mx-0 @min-[33rem]:grid @min-[33rem]:grid-cols-7 " +
  "@min-[33rem]:overflow-visible @min-[33rem]:px-0";
const tile =
  "grid min-h-17 w-15.5 shrink-0 snap-start content-center justify-items-center rounded-control border " +
  "md:min-h-21 md:w-17 md:gap-0.5 @min-[33rem]:w-auto";

/** The days that can be booked. It is a radio group: arrow keys move between the days. */
export function DayStrip({
  days,
  selected,
  onSelect,
}: {
  days: AvailabilityDay[];
  selected: string;
  onSelect: (date: string) => void;
}) {
  const locale = useLocale();
  const tag = formatLocale[locale];
  const { schedule: t, separator } = useMessages("pitches");
  const name = useId();
  const box = useRef<HTMLDivElement>(null);
  const today = days[0]?.date;

  // Sideways only: scrollIntoView could also move the page.
  useEffect(() => {
    const list = box.current;
    const current = list?.querySelector<HTMLElement>("[data-current]");
    if (list && current) list.scrollTo({ left: current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2 });
  }, [selected]);

  return (
    <div className="@container">
      <div ref={box} role="radiogroup" aria-label={t.days} className={strip}>
        {days.map((day, index) => {
          const state = dayState(day);
          const current = day.date === selected;
          const quiet = current ? "text-green-muted" : "text-muted";
          const words = [
            day.date === today && t.today,
          formatDay(day.date, locale, "dateLong"),
            state === "full" && t.dayFull,
            state === "closed" && t.dayClosed,
          ];
          return (
            <label
              key={day.date}
              data-day={day.date}
              data-current={current ? "" : undefined}
              className={cx(
                tile,
                "relative px-1 py-1.5 text-center press md:py-2",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
                current ? "action border-transparent shadow-pill" : "border-line bg-surface hover:border-line-strong",
                !current && state !== "open" && "text-subtle",
                // Weeks start on Saturday; the gap before it separates them.
                startsWeek(day, index) && "ms-3 @min-[33rem]:ms-0",
              )}
            >
              {startsWeek(day, index) ? (
                <span
                  aria-hidden="true"
                  title={t.newWeek}
                  className="absolute inset-y-2 -start-3 w-px bg-line @min-[33rem]:-start-[calc(0.25rem+0.5px)]"
                />
              ) : null}
              <input
                type="radio"
                name={name}
                value={day.date}
                checked={current}
                onChange={(event) => {
                  settle(event.currentTarget.parentElement);
                  onSelect(day.date);
                }}
                aria-label={words.filter(Boolean).join(separator)}
                className="sr-only"
              />
              <span className={cx("text-xs", quiet)}>
                {day.date === today ? t.today : weekdayName(day.weekday, tag, "short")}
              </span>
              <span className={cx("text-xl leading-tight font-bold tabular-nums", state === "full" && "line-through")}>
                {formatNumber(Number(day.date.slice(8)), locale)}
              </span>
              <span className={cx("text-xs", quiet)}>
                {state === "open" ? monthName(day.date, tag) : state === "full" ? t.dayFullShort : t.dayClosed}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function DayStripSkeleton({ days = 14 }: { days?: number }) {
  return (
    <div aria-hidden="true" className="@container">
      <div className={cx(strip, "overflow-hidden")}>
        {Array.from({ length: days }, (_, index) => (
          <Skeleton key={index} turn={index} className={cx(tile, "border-transparent")} />
        ))}
      </div>
    </div>
  );
}
