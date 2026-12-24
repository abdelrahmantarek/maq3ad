"use client";

import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { TicketCut } from "@/components/ui/ticket";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { ScheduleItem } from "../api";
import { phaseOf } from "../domain/agenda";
import { textOf } from "../domain/names";
import { useMinute } from "../lib/use-minute";
import { AddToCalendar } from "./AddToCalendar";
import { Emblem, ItemFacts, ItemFoot, ItemStatus, KindBadge, NoticeBadge } from "./item-parts";

/** The nearest booking: the card of the list with the scoreboard counting down to it. */
export function NextUpCard({
  item,
  onStarted,
}: {
  item: ScheduleItem;
  /** The countdown reached zero: whoever loaded the item may want to load again. */
  onStarted?: () => void;
}) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const now = useMinute();
  const ongoing = now !== null && phaseOf(item, now) === "ongoing";
  return (
    <Card as="article" padded={false} className="border-line-strong">
      {/* On a phone the countdown comes before the facts, to be in sight when the page opens. */}
      <div className="grid grid-cols-1 gap-2 p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-center md:gap-x-8 md:gap-y-2.5 md:p-6 md:pb-5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 md:justify-start">
          <KindBadge kind={item.kind} />
          <div className="flex flex-wrap gap-1.5">
            {item.notice ? <NoticeBadge notice={item.notice} /> : null}
            <ItemStatus item={item} now={now} />
          </div>
        </div>
        <div className="flex items-center gap-2.5 md:col-start-1 md:gap-3">
          <Emblem item={item} />
          <h3 className="min-w-0 text-xl md:text-2xl">{textOf(item.title, locale)}</h3>
        </div>
        {ongoing ? null : (
          <div className="grid justify-items-center py-0.5 md:col-start-2 md:row-span-3 md:row-start-1">
            <Countdown to={item.startsAt} variant="board" className="max-w-none md:max-w-none" onEnd={onStarted} />
          </div>
        )}
        <div className="md:col-start-1">
          <ItemFacts item={item} />
        </div>
      </div>
      <TicketCut />
      <ItemFoot item={item}>
        <div className="flex w-full flex-wrap gap-2 md:ms-4 md:w-auto md:gap-2.5">
          <LinkButton href={localePath(locale, item.path)} className="flex-1 whitespace-nowrap">
            {t.bookings.next.details}
          </LinkButton>
          <AddToCalendar item={item} className="flex-1 whitespace-nowrap" />
        </div>
      </ItemFoot>
    </Card>
  );
}
