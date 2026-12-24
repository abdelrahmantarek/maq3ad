"use client";

import { useState, type ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { Skeleton } from "@/components/ui/skeleton";
import { zoneName } from "@/i18n/zones";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { ScheduleItem } from "../../api";
import { dayOf, isPending, neverConfirmed, phaseOf } from "../../domain/agenda";
import { detailLine, textOf } from "../../domain/names";
import { completePath } from "../../domain/pending-bar";
import { CalendarChoices } from "../AddToCalendar";
import { Emblem, ItemStatus, KindBadge, TimeRange, useQuantityText } from "../item-parts";

/** The booking opened from the calendar: a panel beside it on wide screens, a sheet on phones. */
export function ItemPanel({
  open,
  item,
  loading,
  now,
  onClose,
}: {
  open: boolean;
  /** Undefined while loading, or when the address names a booking that is not in the calendar. */
  item: ScheduleItem | undefined;
  loading: boolean;
  now: number;
  onClose: () => void;
}) {
  const locale = useLocale();
  const t = useMessages("schedule");
  // The address forgets the item before the panel has slid away: keep showing it meanwhile.
  const [shown, setShown] = useState(item);
  if (open && item !== shown) setShown(item);
  const pending = shown ? isPending(shown, now) : false;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      placement="side"
      title={shown ? textOf(shown.title, locale) : t.calendar.details}
      footer={
        shown ? (
          <LinkButton href={localePath(locale, pending ? completePath(shown) : shown.path)} className="flex-1">
            {pending ? t.item.complete : t.item.open}
          </LinkButton>
        ) : undefined
      }
    >
      {shown ? (
        <Details item={shown} now={now} pending={pending} />
      ) : loading ? (
        <div className="grid gap-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-5 w-52" />
        </div>
      ) : (
        <p className="text-muted">{t.calendar.missing}</p>
      )}
    </Dialog>
  );
}

function Details({ item, now, pending }: { item: ScheduleItem; now: number; pending: boolean }) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const quantity = useQuantityText();
  const ahead = phaseOf(item, now) === "ahead";
  return (
    <div className="grid gap-3.5 md:gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Emblem item={item} />
        <KindBadge kind={item.kind} />
        <ItemStatus item={item} now={now} />
      </div>
      <p className="text-muted">{detailLine(item, locale)}</p>
      {item.notice ? (
        <Notice tone="warn" title={t.notice[item.notice].badge}>
          {t.notice[item.notice].body}
        </Notice>
      ) : null}
      {pending && item.deadlineAt ? (
        <Notice tone="warn">
          {t.item.deadline} <Countdown to={item.deadlineAt} announce className="text-warn" />
        </Notice>
      ) : item.status === "confirmed" && ahead ? (
        <Countdown to={item.startsAt} variant="board" />
      ) : null}
      <dl className="grid gap-2.5 md:gap-4">
        <Fact term={t.item.when}>
          <span className="block font-bold">{formatDay(dayOf(item), locale)}</span>
          <TimeRange item={item} className="block" />
          <span className="block text-sm text-muted">{zoneName(item.timeZone, locale)}</span>
        </Fact>
        <Fact term={t.item.where}>
          <span className="block font-bold">{textOf(item.place.name, locale)}</span>
          <span className="block text-sm text-muted">{textOf(item.place.city, locale)}</span>
        </Fact>
        <Fact term={t.item.quantity}>{quantity(item)}</Fact>
        {neverConfirmed(item) ? null : (
          <Fact term={t.item.total}>
            <Price minor={item.totalMinor} currency={item.currency} locale={locale} className="font-bold" />{" "}
            <span className="text-sm text-muted">{t.item.totalNote}</span>
          </Fact>
        )}
        {/* A basket of seats gets its reference when it becomes an order. */}
        {item.code ? (
          <Fact term={t.item.code}>
            <bdi dir="ltr" className="font-bold tracking-wider text-green select-all">
              {item.code}
            </bdi>
          </Fact>
        ) : null}
      </dl>
      {item.status === "confirmed" && ahead ? (
        <section className="grid gap-3 border-t border-line-soft pt-5">
          <h3 className="text-lg">{t.export.add}</h3>
          <CalendarChoices item={item} />
        </section>
      ) : null}
    </div>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}
