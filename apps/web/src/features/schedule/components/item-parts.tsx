"use client";

import type { ReactNode } from "react";
import { StatusPill, Badge, type Tone } from "@/components/ui/badge";
import { AlertIcon, PitchIcon, TicketIcon } from "@/components/ui/icons";
import { Price } from "@/components/ui/price";
import { TeamCrest } from "@/features/matches/components/TeamCrest";
import { crests } from "@/features/matches/crests";
import type { Locale } from "@/i18n";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { ScheduleItem, ScheduleStatus } from "../api";
import { dayOf, endsNextDay, neverConfirmed, phaseOf } from "../domain/agenda";
import { endTime, startTime } from "../domain/labels";
import { detailLine, teamsOf, textOf, whereabouts } from "../domain/names";

export function KindIcon({ kind, className }: { kind: ScheduleItem["kind"]; className?: string }) {
  const Icon = kind === "match" ? TicketIcon : PitchIcon;
  return <Icon className={className} />;
}

export function KindBadge({ kind }: { kind: ScheduleItem["kind"] }) {
  return <Badge>{useMessages("schedule").item[kind]}</Badge>;
}

const emblems = {
  sm: { crest: "size-5", tile: "size-5 [&_svg]:size-3.5" },
  md: { crest: "size-7 md:size-9", tile: "size-7 [&_svg]:size-4 md:size-9 md:[&_svg]:size-5" },
};

/**
 * What a booking is recognised by, before its name: the crests of the two teams, or a pitch. It
 * says nothing to a screen reader; the name beside it does.
 */
export function Emblem({ item, size = "md", muted = false }: { item: ScheduleItem; size?: "sm" | "md"; muted?: boolean }) {
  const locale = useLocale();
  const look = emblems[size];
  const teams = teamsOf(item)?.filter((team) => team.slug in crests) ?? [];
  return (
    <span aria-hidden="true" className={cx("flex shrink-0 items-center gap-1", muted && "opacity-60")}>
      {teams.length === 2 ? (
        teams.map(({ slug, name }) => (
          <TeamCrest key={slug} team={{ id: slug, slug, name, short: "", colors: ["", ""] }} locale={locale} className={look.crest} />
        ))
      ) : (
        <span className={cx("grid place-items-center rounded-xs bg-accent-soft text-accent-text", look.tile)}>
          <KindIcon kind={item.kind} />
        </span>
      )}
    </span>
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

/** `now` (server time) turns a confirmed booking into one that is happening now, or has ended. */
export function ItemStatus({ item, now }: { item: ScheduleItem; now: number | null }) {
  const names = useMessages("schedule").status;
  const phase = now !== null && item.status === "confirmed" ? phaseOf(item, now) : null;
  if (phase === "ongoing") return <StatusPill tone="accent" className={wrap}>{names.ongoing}</StatusPill>;
  // "Not completed" for a hold that was given up, as for one whose time ran out. The server leaves
  // a ticket confirmed after its match.
  const status = neverConfirmed(item) ? "expired" : phase === "ended" ? "completed" : item.status;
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

/** One line under the title: the venue, or the kind of pitch when the venue is the title itself. */
export function whereLine(item: ScheduleItem, locale: Locale): string {
  const place = textOf(item.place.name, locale);
  return place === textOf(item.title, locale) ? detailLine(item, locale) || place : place;
}

/** "8:00 pm – 10:00 pm", with a word when it runs past midnight. */
export function TimeRange({ item, className }: { item: ScheduleItem; className?: string }) {
  const locale = useLocale();
  const t = useMessages("schedule");
  return (
    <span className={className}>
      <time dateTime={item.startsAt} className="whitespace-nowrap">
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

/** When, where, and what exactly: the quiet lines under a booking's title. */
export function ItemFacts({ item }: { item: ScheduleItem }) {
  const locale = useLocale();
  const quantity = useQuantityText();
  return (
    <div className="grid gap-0.5 text-sm text-muted md:gap-1">
      <p className="text-text">
        {formatDay(dayOf(item), locale)} · <TimeRange item={item} />
      </p>
      <p>{whereabouts(item, locale)}</p>
      <p>{[detailLine(item, locale), quantity(item)].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/** The foot of a booking's card: its reference and what it costs. Nothing for a basket that was given up. */
export function ItemFoot({ item, children }: { item: ScheduleItem; children?: ReactNode }) {
  const t = useMessages("schedule").item;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-3 py-2.5 md:gap-x-7 md:px-5 md:py-4">
      {item.code ? (
        <p className="grid flex-1">
          <span className="text-xs text-muted">{t.code}</span>
          <bdi dir="ltr" className="justify-self-start font-bold tracking-wider whitespace-nowrap text-green">
            {item.code}
          </bdi>
        </p>
      ) : null}
      {/* An amount beside a hold that was never completed would read as money paid. */}
      {neverConfirmed(item) ? null : (
        <p className="ms-auto grid justify-items-end text-xs text-muted">
          <ItemTotal item={item} className="text-lg md:text-xl" />
          {t.totalNote}
        </p>
      )}
      {children}
    </div>
  );
}

export function ItemTotal({ item, className }: { item: ScheduleItem; className?: string }) {
  const locale = useLocale();
  return <Price minor={item.totalMinor} currency={item.currency} locale={locale} className={cx("font-bold text-green", className)} />;
}
