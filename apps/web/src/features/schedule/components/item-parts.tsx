"use client";

import { StatusPill, Badge, type Tone } from "@/components/ui/badge";
import { AlertIcon, PitchIcon, TicketIcon } from "@/components/ui/icons";
import { pick, type Locale } from "@/i18n";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { ScheduleItem, ScheduleStatus } from "../api";
import { dayOf, endsNextDay, neverConfirmed, phaseOf } from "../domain/agenda";
import { dateTile, endTime, startTime } from "../domain/labels";

/** Colour of a kind wherever it appears: matches are the lit seat, pitches are grass. */
export const kindTone = { match: "accent", pitch: "pitch" } as const satisfies Record<ScheduleItem["kind"], Tone>;

export function KindIcon({ kind, className }: { kind: ScheduleItem["kind"]; className?: string }) {
  const Icon = kind === "match" ? TicketIcon : PitchIcon;
  return <Icon className={className} />;
}

export function KindBadge({ kind }: { kind: ScheduleItem["kind"] }) {
  const t = useMessages("schedule").item;
  return (
    <Badge tone={kindTone[kind]} icon={<KindIcon kind={kind} className="size-3.5" />}>
      {t[kind]}
    </Badge>
  );
}

const statusTone: Record<ScheduleStatus, Tone> = {
  held: "warn",
  pendingPayment: "warn",
  confirmed: "success",
  completed: "neutral",
  cancelled: "danger",
  expired: "neutral",
  noShow: "neutral",
};

/** In a narrow column or with enlarged text a pair of words takes two lines instead of leaving its card. */
const wrap = "whitespace-normal!";

/** `now` (server time) turns a confirmed booking that has started into "happening now". */
export function ItemStatus({ item, now }: { item: ScheduleItem; now: number | null }) {
  const t = useMessages("schedule");
  const names = useMessages("common").bookingStatus;
  if (now !== null && item.status === "confirmed" && phaseOf(item, now) === "ongoing") {
    return <StatusPill tone="accent" className={wrap}>{t.status.ongoing}</StatusPill>;
  }
  // "Not completed" for a hold that was given up, as for one whose time ran out.
  const status = neverConfirmed(item) ? "expired" : item.status;
  return <StatusPill tone={statusTone[status]} className={wrap}>{names[status]}</StatusPill>;
}

export function NoticeBadge({ notice }: { notice: NonNullable<ScheduleItem["notice"]> }) {
  const t = useMessages("schedule").notice;
  return (
    <Badge tone="warn" icon={<AlertIcon className="size-3.5" />} className={wrap}>
      {t[notice].badge}
    </Badge>
  );
}

/** A leaf of the wall calendar: weekday, day, month. */
export function DateLeaf({ item, muted = false }: { item: ScheduleItem; muted?: boolean }) {
  const locale = useLocale();
  const leaf = dateTile(dayOf(item), locale);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid w-14 shrink-0 content-center justify-items-center rounded-seat border border-line-soft bg-surface-2 py-1.5",
        muted && "opacity-60",
      )}
    >
      <span className="max-w-full truncate px-0.5 text-xs leading-tight text-muted">{leaf.weekday}</span>
      <span className="text-xl leading-tight font-bold tabular-nums">{leaf.day}</span>
      <span className="max-w-full truncate px-0.5 text-xs leading-tight text-muted">{leaf.month}</span>
    </span>
  );
}

/** One line under the title: the venue, or the kind of pitch when the venue is the title itself. */
export function whereLine(item: ScheduleItem, locale: Locale): string {
  const place = pick(item.place.name, locale);
  return place === pick(item.title, locale) ? pick(item.subtitle, locale) : place;
}

/** "8:00 pm – 10:00 pm", with a word when it runs past midnight. */
export function TimeRange({ item, className }: { item: ScheduleItem; className?: string }) {
  const locale = useLocale();
  const t = useMessages("schedule");
  return (
    <span className={className}>
      <time dateTime={item.startsAt}>
        {fill(t.item.range, { from: startTime(item, locale), to: endTime(item, locale) })}
      </time>
      {endsNextDay(item) ? <span className="text-subtle"> · {t.calendar.nextDay}</span> : null}
    </span>
  );
}

export function useQuantityText(): (item: ScheduleItem) => string {
  const locale = useLocale();
  const t = useMessages("schedule").item;
  return (item) => plural(locale, item.quantity, item.kind === "match" ? t.tickets : t.slots);
}
