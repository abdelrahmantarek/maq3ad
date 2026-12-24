"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { BookingsIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/page";
import { SegmentedLinks } from "@/components/ui/segmented";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { SaveWithAccount } from "@/features/auth/components/SaveWithAccount";
import { SessionGate } from "@/features/auth/components/SessionGate";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill } from "@/lib/text";
import type { ScheduleItem } from "../api";
import { isPending, needingAttention, splitUpcoming, withCalledOff } from "../domain/agenda";
import { PLACE_TIME_ZONE, addDays, localParts } from "../domain/dates";
import { completePath } from "../domain/pending-bar";
import { usePending, useRange, useScopePages } from "../lib/queries";
import { useMinute } from "../lib/use-minute";
import { BookingRow } from "./BookingRow";
import { NextUpCard } from "./NextUpCard";
import { NothingBooked } from "./NothingBooked";

const PAGE_SIZE = 20;
/** How far ahead staff changes are looked for: further than anything can be booked. */
const NOTICE_DAYS = 180;

export function BookingsView() {
  const locale = useLocale();
  const t = useMessages("schedule").bookings;
  const past = useSearchParams().get("tab") === "past";
  const path = localePath(locale, "/bookings");
  return (
    <div className="grid grid-cols-1 gap-6 md:gap-8">
      <SegmentedLinks
        label={t.tabs.label}
        items={[
          { href: path, label: t.tabs.upcoming, current: !past },
          { href: `${path}?tab=past`, label: t.tabs.past, current: past },
        ]}
      />
      <SessionGate
        loading={<BookingsSkeleton />}
        none={past ? <NoPastBookings /> : <NothingBooked page="/bookings" />}
      >
        {past ? <PastBookings /> : <UpcomingBookings />}
      </SessionGate>
    </div>
  );
}

export function BookingsSkeleton() {
  const label = useMessages("schedule").bookings.loading;
  return (
    <LoadingRegion label={label} className="grid gap-4">
      <Skeleton className="h-64 rounded-panel" />
      <Skeleton turn={1} className="h-36 rounded-card" />
      <Skeleton turn={2} className="h-36 rounded-card" />
    </LoadingRegion>
  );
}

function PendingRow({ item, now, onEnd }: { item: ScheduleItem; now: number | null; onEnd: () => void }) {
  const locale = useLocale();
  const t = useMessages("schedule");
  return (
    <BookingRow
      item={item}
      now={now}
      tone="warn"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {t.item.deadline}{" "}
            {item.deadlineAt ? <Countdown to={item.deadlineAt} announce onEnd={onEnd} className="text-lg text-warn" /> : null}
          </p>
          <LinkButton href={localePath(locale, completePath(item))}>{t.bookings.pending.complete}</LinkButton>
        </div>
      }
    />
  );
}

function NoticeRow({ item, now }: { item: ScheduleItem; now: number | null }) {
  const locale = useLocale();
  const t = useMessages("schedule").notice;
  if (!item.notice) return null;
  const notice = t[item.notice];
  return (
    <BookingRow
      item={item}
      now={now}
      tone="warn"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex-1 basis-60 text-sm">{notice.body}</p>
          <LinkButton variant="secondary" href={localePath(locale, item.path)}>
            {notice.action}
          </LinkButton>
        </div>
      }
    />
  );
}

/** Everything from today on, whatever its state. */
function useComing(now: number | null) {
  const today = now === null ? null : localParts(now, PLACE_TIME_ZONE).date;
  return useRange(today, today === null ? null : addDays(today, NOTICE_DAYS));
}

function UpcomingBookings() {
  const locale = useLocale();
  const t = useMessages("schedule").bookings;
  const now = useMinute();
  const [pages, setPages] = useState(1);
  const upcoming = useScopePages("upcoming", pages, PAGE_SIZE);
  const pending = usePending();
  // Bookings staff cancelled are no longer "upcoming", yet their owner must hear about them here.
  const range = useComing(now);

  if (upcoming.error !== undefined && !upcoming.data) {
    return <ErrorState error={upcoming.error} onRetry={upcoming.reload} busy={upcoming.loading} />;
  }
  if (now === null || !upcoming.data || (!pending.data && !pending.error)) return <BookingsSkeleton />;

  const unpaid = (pending.data?.items ?? []).filter((item) => isPending(item, now));
  const changed = needingAttention(range.data ?? upcoming.data.items, now);
  const shownAbove = new Set(changed.map((item) => item.id));
  const { next, rest } = splitUpcoming(upcoming.data.items, now);
  const later = rest.filter((item) => !shownAbove.has(item.id));
  const reload = () => {
    upcoming.reload();
    pending.reload();
  };
  if (!next && unpaid.length === 0 && changed.length === 0) return <NothingBooked page="/bookings" />;
  const hasMore = upcoming.data.total > pages * PAGE_SIZE;

  return (
    <div className="arrive grid grid-cols-1 gap-10">
      {unpaid.length > 0 ? (
        <Section title={t.pending.title} intro={t.pending.body}>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
            {unpaid.map((item) => (
              <li key={item.id}>
                <PendingRow item={item} now={now} onEnd={reload} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {changed.length > 0 ? (
        <Section title={t.attention.title} intro={t.attention.body}>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
            {changed.map((item) => (
              <li key={item.id}>
                <NoticeRow item={item} now={now} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {next ? (
        <Section title={t.next.title}>
          <NextUpCard item={next} onStarted={reload} />
        </Section>
      ) : null}
      <SaveWithAccount />
      {later.length > 0 ? (
        <Section title={t.later}>
          <BookingList items={later} now={now} />
          {hasMore ? (
            <Button variant="secondary" className="justify-self-center" busy={upcoming.loading} onClick={() => setPages(pages + 1)}>
              {t.more}
            </Button>
          ) : null}
        </Section>
      ) : null}
      <p className="sr-only" role="status">
        {fill(t.showing, {
          shown: formatNumber(upcoming.data.items.length, locale),
          total: formatNumber(upcoming.data.total, locale),
        })}
      </p>
    </div>
  );
}

function BookingList({ items, now }: { items: ScheduleItem[]; now: number | null }) {
  return (
    <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
      {items.map((item) => (
        <li key={item.id} className="arrive">
          <BookingRow item={item} now={now} />
        </li>
      ))}
    </ul>
  );
}

function NoPastBookings() {
  const t = useMessages("schedule").bookings.emptyPast;
  return (
    <EmptyState icon={<BookingsIcon />} title={t.title}>
      {t.body}
    </EmptyState>
  );
}

function PastBookings() {
  const locale = useLocale();
  const t = useMessages("schedule").bookings;
  const now = useMinute();
  const [pages, setPages] = useState(1);
  const past = useScopePages("past", pages, PAGE_SIZE);
  // What staff cancelled belongs here at once, not only when its time would have been over.
  const range = useComing(now);

  const failed = past.data === undefined ? past : range.data === undefined ? range : null;
  if (failed?.error !== undefined) {
    return <ErrorState error={failed.error} onRetry={failed.reload} busy={failed.loading} />;
  }
  if (now === null || !past.data || !range.data) return <BookingsSkeleton />;
  const items = withCalledOff(past.data.items, range.data, now);
  if (items.length === 0) return <NoPastBookings />;
  const shown = items.length;
  const total = past.data.total + shown - past.data.items.length;
  return (
    <div className="arrive grid gap-5">
      <BookingList items={items} now={now} />
      <div className="grid justify-items-center gap-3">
        <p role="status" className="text-sm text-muted">
          {fill(t.showing, { shown: formatNumber(shown, locale), total: formatNumber(total, locale) })}
        </p>
        {total > shown ? (
          <Button variant="secondary" busy={past.loading} onClick={() => setPages(pages + 1)}>
            {t.more}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
