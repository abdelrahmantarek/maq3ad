"use client";

import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { ClockIcon, MapPinIcon } from "@/components/ui/icons";
import { pick } from "@/i18n";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { ScheduleItem } from "../api";
import { phaseOf } from "../domain/agenda";
import { useMinute } from "../lib/use-minute";
import { AddToCalendar } from "./AddToCalendar";
import { ItemStatus, KindBadge, NoticeBadge, useQuantityText } from "./item-parts";

/** The nearest booking, large, with the scoreboard counting down to it. */
export function NextUpCard({
  item,
  headingLevel = 3,
  onStarted,
}: {
  item: ScheduleItem;
  headingLevel?: 2 | 3;
  /** The countdown reached zero: whoever loaded the item may want to load again. */
  onStarted?: () => void;
}) {
  const locale = useLocale();
  const t = useMessages("schedule");
  const now = useMinute();
  const quantity = useQuantityText();
  const ongoing = now !== null && phaseOf(item, now) === "ongoing";
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="grid grid-cols-1 items-center gap-5 rounded-panel border border-accent-line bg-surface bg-[radial-gradient(120%_140%_at_50%_-40%,var(--mq-accent-soft),transparent_60%)] p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] md:gap-8 md:p-7">
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-1.5">
          <KindBadge kind={item.kind} />
          {ongoing ? <ItemStatus item={item} now={now} /> : null}
          {item.notice ? <NoticeBadge notice={item.notice} /> : null}
        </div>
        <Heading className="text-2xl">{pick(item.title, locale)}</Heading>
        <p className="text-sm text-muted">
          {pick(item.subtitle, locale)} · {quantity(item)}
        </p>
        <p className="flex items-start gap-2">
          <ClockIcon className="mt-1 text-accent-text" />
          <DateTime iso={item.startsAt} timeZone={item.timeZone} locale={locale} format="dateTimeLong" showZone />
        </p>
        <p className="flex items-start gap-2 text-muted">
          <MapPinIcon className="mt-1 text-accent-text" />
          <span>
            {pick(item.place.name, locale)}
            {locale === "ar" ? "، " : ", "}
            {pick(item.place.city, locale)}
          </span>
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4">
        {ongoing ? null : <Countdown to={item.startsAt} variant="board" className="max-w-none" onEnd={onStarted} />}
        <div className="flex flex-wrap justify-center gap-2.5">
          <LinkButton href={localePath(locale, item.path)} className="flex-1 sm:whitespace-nowrap">
            {t.bookings.next.details}
          </LinkButton>
          <AddToCalendar item={item} className="flex-1 sm:whitespace-nowrap" />
        </div>
      </div>
    </article>
  );
}
