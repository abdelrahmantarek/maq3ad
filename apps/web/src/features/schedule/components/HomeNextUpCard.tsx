"use client";

import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { AlertIcon } from "@/components/ui/icons";
import { SectionLink } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { Ticket, TicketCut } from "@/components/ui/ticket";
import type { Dictionary } from "@/i18n";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { phaseOf } from "../domain/agenda";
import { textOf } from "../domain/names";
import { useNextItem } from "../lib/queries";
import { useMinute } from "../lib/use-minute";
import { Emblem, whereLine } from "./item-parts";

type Words = Pick<Dictionary["schedule"], "home" | "item" | "notice">;

/**
 * Nothing for visitors without a booking ahead. For someone with a session the place is held
 * at the card's height while the answer is on its way, so the page does not move twice.
 */
export function HomeNextUpCard({ t }: { t: Words }) {
  const locale = useLocale();
  const now = useMinute();
  const next = useNextItem();
  const item = next.data?.item;
  if (now === null || item === null || (item === undefined && !next.loading)) return null;
  if (item === undefined) return <Skeleton className="h-59 rounded-card md:h-46" />;
  const phase = phaseOf(item, now);
  if (phase === "ended" || phase === "void") return null;

  return (
    <Ticket as="section" aria-labelledby="home-next-up" className="arrive min-h-59 md:min-h-46 md:flex-row">
      <div className="grid flex-1 content-center justify-items-start gap-1 p-3.5 md:gap-1.5 md:p-6">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-4">
          <h2 id="home-next-up" className="text-sm text-green">
            {t.home.title}
          </h2>
          <SectionLink href={localePath(locale, "/bookings")}>{t.home.all}</SectionLink>
        </div>
        <div className="flex items-center gap-2.5">
          <Emblem item={item} />
          <p className="min-w-0 text-xl leading-snug font-bold">{textOf(item.title, locale)}</p>
        </div>
        <p className="text-sm text-muted">
          <DateTime iso={item.startsAt} timeZone={item.timeZone} locale={locale} format="dateTimeLong" />
          {" · "}
          {whereLine(item, locale)}
        </p>
        {item.notice ? (
          <p className="flex items-start gap-1.5 text-sm font-bold text-warn">
            <AlertIcon className="mt-0.5 size-4" />
            {t.notice[item.notice].badge}
          </p>
        ) : null}
        <LinkButton size="sm" className="mt-1.5" href={localePath(locale, item.path)}>
          {t.home.open}
        </LinkButton>
      </div>
      {phase === "ongoing" ? null : (
        <>
          <TicketCut from="md" />
          <div className="grid place-items-center p-3.5 md:w-88 md:px-6 md:py-4">
            <Countdown to={item.startsAt} variant="board" onEnd={next.reload} />
          </div>
        </>
      )}
    </Ticket>
  );
}
