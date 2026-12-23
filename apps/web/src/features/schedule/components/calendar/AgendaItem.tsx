"use client";

import { pick } from "@/i18n";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import type { ScheduleItem } from "../../api";
import { endsNextDay, phaseOf } from "../../domain/agenda";
import { timeLeftText } from "../../domain/countdown";
import { endTime, startTime } from "../../domain/labels";
import { ItemStatus, KindIcon, NoticeBadge, whereLine } from "../item-parts";
import type { Calendar } from "./use-calendar";

export const kindEdge = { match: "bg-accent", pitch: "bg-pitch" } as const;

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
        "relative grid gap-x-3 gap-y-1 overflow-hidden rounded-control border border-line-soft bg-surface-2 py-3 ps-4 pe-3 transition-colors hover:border-accent-line hover:bg-surface-3",
        !compact && "grid-cols-[4rem_minmax(0,1fr)] sm:grid-cols-[4.75rem_minmax(0,1fr)]",
        phase === "ongoing" && "border-accent-line",
        over && "bg-bg-raised",
      )}
    >
      <span aria-hidden="true" className={cx("absolute inset-y-0 start-0 w-1", kindEdge[item.kind], over && "opacity-40")} />
      <span className={cx("text-sm tabular-nums", compact ? "flex flex-wrap gap-x-1.5" : "grid content-start")}>
        <time dateTime={item.startsAt} className={cx("font-bold", over && "text-muted")}>
          {startTime(item, locale)}
        </time>
        <span className="text-xs text-muted">
          <span className="sr-only">– </span>
          {endTime(item, locale)}
          {endsNextDay(item) ? <span className="block text-subtle">{t.calendar.nextDay}</span> : null}
        </span>
      </span>
      <span className="grid min-w-0 content-start gap-1">
        <span
          className={cx(
            "flex items-start gap-1.5 font-bold",
            compact && "text-sm",
            over && "text-muted",
            phase === "void" && "line-through",
          )}
        >
          <KindIcon
            kind={item.kind}
            className={cx("mt-1 size-4", item.kind === "match" ? "text-accent-text" : "text-pitch-text")}
          />
          <span className="min-w-0">
            <span className="sr-only">{t.item[item.kind]}: </span>
            {pick(item.title, locale)}
          </span>
        </span>
        <span className="text-xs text-muted">{whereLine(item, locale)}</span>
        {left ? (
          <span className="text-xs font-bold text-accent-text">{fill(t.item.startsIn, { time: left })}</span>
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
