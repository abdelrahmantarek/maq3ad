"use client";

import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { formatInstant } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { ScheduleItem } from "../api";
import { textOf } from "../domain/names";
import { completePath } from "../domain/pending-bar";
import { Emblem, ItemTotal, useQuantityText } from "./item-parts";

/**
 * What is kept for the visitor for a few minutes: a line for each, with the time that is left
 * and the way to finish. Short on purpose, because the next booking has to stay in sight below.
 */
export function PendingList({ items, onEnd }: { items: readonly ScheduleItem[]; onEnd: () => void }) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const quantity = useQuantityText();
  return (
    <ul className="grid divide-y divide-dashed divide-warn-line rounded-card border border-warn-line bg-warn-soft px-3 md:px-5">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 py-2 md:gap-x-5 md:py-3.5">
          <span className="max-md:hidden">
            <Emblem item={item} />
          </span>
          <div className="min-w-0 flex-1 basis-34">
            <h3 className="text-sm md:text-lg">
              <Link href={localePath(locale, item.path)} className="hover:underline hover:underline-offset-4">
                {textOf(item.title, locale)}
              </Link>
            </h3>
            <p className="text-xs text-muted md:text-sm">
              {formatInstant(item.startsAt, item.timeZone, locale, "dateTime")}
              <span className="max-md:hidden">
                {" · "}
                {quantity(item)}
                {" · "}
                <ItemTotal item={item} className="text-text!" /> {t.item.totalNote}
              </span>
            </p>
          </div>
          <p className="flex items-center gap-2 text-sm text-warn">
            <span className="max-md:sr-only">{t.item.deadline}</span>
            {item.deadlineAt ? <Countdown to={item.deadlineAt} announce onEnd={onEnd} className="text-lg md:text-xl" /> : null}
          </p>
          <LinkButton size="sm" href={localePath(locale, completePath(item))} aria-label={t.bookings.pending.complete}>
            <span className="md:hidden">{t.pendingBar.complete}</span>
            <span className="max-md:hidden">{t.bookings.pending.complete}</span>
          </LinkButton>
        </li>
      ))}
    </ul>
  );
}
