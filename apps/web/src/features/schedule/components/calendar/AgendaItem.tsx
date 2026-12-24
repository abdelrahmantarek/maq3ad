"use client";

import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { endsNextDay, phaseOf } from "../../domain/agenda";
import { timeLeftText } from "../../domain/countdown";
import { endTime, startTime } from "../../domain/labels";
import { textOf } from "../../domain/names";
import { Emblem, ItemStatus, NoticeBadge, whereLine } from "../item-parts";
import type { Calendar } from "./use-calendar";

/** One booking in a day's list: its hours, what and where. Opens the details beside the calendar. */
export function AgendaItem({
  item,
  now,
  calendar,
  countdown = false,
  compact = false,
}: {
  item: ScheduleItem;
  now: number;
  calendar: Calendar;
  /** Adds the time left, for the nearest booking. */
  countdown?: boolean;
  /** Narrow columns: hours above the title instead of beside it. */
  compact?: boolean;
}) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const phase = phaseOf(item, now);
  const over = phase === "ended" || phase === "void";
  const left = countdown ? timeLeftText(Date.parse(item.startsAt), now, t.units, locale) : null;
  const plain = item.status === "confirmed" && phase === "ahead";
  return (
    <a
      href={calendar.hrefOf(item)}
      onClick={(event) => calendar.open(event, item)}
      aria-haspopup="dialog"
      className={cx(
        "relative grid gap-x-3 gap-y-1 border bg-surface press-card",
        compact
          ? "rounded-control p-2.5"
          : "grid-cols-[3.5rem_minmax(0,1fr)] rounded-card p-3 shadow-raised md:grid-cols-[4.75rem_minmax(0,1fr)] md:p-4",
        countdown || phase === "ongoing" ? "border-line-strong" : "border-line",
      )}
    >
      <span className={cx("text-sm tabular-nums", compact ? "flex flex-wrap gap-x-1.5" : "grid content-start")}>
        <time dateTime={item.startsAt} className={cx("font-bold", over && "text-muted")}>
          {startTime(item, locale)}
        </time>
        <span className="text-xs text-muted">
          <span className="sr-only">– </span>
          {endTime(item, locale)}
        </span>
      </span>
      <span className="grid min-w-0 content-start gap-1">
        {compact ? <Emblem item={item} size="sm" muted={over} /> : null}
        <span className={cx("flex flex-wrap items-start gap-x-2 gap-y-1 font-bold", compact && "text-sm", over && "text-muted", phase === "void" && "line-through")}>
          {compact ? null : <Emblem item={item} size="sm" muted={over} />}
          <span className="min-w-0 flex-1 basis-24">
            <span className="sr-only">{t.item[item.kind]}: </span>
            {textOf(item.title, locale)}
          </span>
        </span>
        <span className="text-xs text-muted">
          {whereLine(item, locale)}
          {endsNextDay(item) ? ` · ${t.calendar.nextDay}` : null}
        </span>
        {left ? (
          <span className="text-xs font-bold text-green">{fill(t.item.startsIn, { time: left })}</span>
        ) : null}
        {item.notice || !plain ? (
          <span className="mt-0.5 flex flex-wrap gap-1.5">
            {item.notice ? <NoticeBadge notice={item.notice} /> : null}
            {plain ? null : <ItemStatus item={item} now={now} />}
          </span>
        ) : null}
      </span>
    </a>
  );
}

/** Where the day stands: the line moves down the list as the hours pass. */
export function NowLine({ now, timeZone }: { now: number; timeZone: string }) {
  const locale = useLocale();
  const t = useMessages("schedule").calendar;
  const time = startTime({ startsAt: new Date(now).toISOString(), timeZone }, locale);
  return (
    <span data-now-line className="flex items-center gap-2 text-xs font-bold text-danger">
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {fill(t.nowAt, { time })}
      <span aria-hidden="true" className="h-px flex-1 bg-current opacity-60" />
    </span>
  );
}
