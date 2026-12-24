"use client";

import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { AlertIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Ticket, TicketCut, TicketHeader } from "@/components/ui/ticket";
import { pick, type Dictionary } from "@/i18n";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { phaseOf } from "../domain/agenda";
import { useNextItem } from "../lib/queries";
import { useMinute } from "../lib/use-minute";
import { KindIcon, whereLine } from "./item-parts";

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
  if (item === undefined) return <Skeleton className="mb-10 h-66 rounded-card md:mb-14 md:h-52" />;
  const phase = phaseOf(item, now);
  if (phase === "ended" || phase === "void") return null;

  return (
    <Ticket as="section" aria-labelledby="home-next-up" className="arrive mb-10 min-h-66 md:mb-14 md:min-h-52">
      <TicketHeader>
        <h2 id="home-next-up" className="flex items-center gap-2 text-sm">
          <KindIcon kind={item.kind} className="size-4" />
          {t.home.title}
        </h2>
        <Link
          className="relative font-normal text-green-muted underline underline-offset-4 after:absolute after:-inset-3 hover:text-green-ink"
          href={localePath(locale, "/bookings")}
        >
          {t.home.all}
        </Link>
      </TicketHeader>
      <div className="flex flex-1 flex-col md:flex-row">
        <div className="grid flex-1 content-center justify-items-start gap-1 p-3.5 md:gap-1.5 md:p-6">
          <p className="text-xl font-bold">{pick(item.title, locale)}</p>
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
      </div>
    </Ticket>
  );
}
