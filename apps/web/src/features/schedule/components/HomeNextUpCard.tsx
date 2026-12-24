"use client";

import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { AlertIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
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
  if (item === undefined) return <Skeleton className="mb-12 h-72 rounded-panel md:h-44" />;
  const phase = phaseOf(item, now);
  if (phase === "ended" || phase === "void") return null;

  return (
    <section
      aria-labelledby="home-next-up"
      className="arrive mb-12 grid min-h-72 items-center gap-5 rounded-panel border border-accent-line bg-surface bg-[radial-gradient(120%_140%_at_50%_-40%,var(--mq-accent-soft),transparent_60%)] p-5 md:min-h-44 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:gap-8 md:px-7"
    >
      <div className="grid gap-1.5">
        <h2 id="home-next-up" className="flex items-center gap-2 text-sm text-accent-text">
          <KindIcon kind={item.kind} className="size-4" />
          {t.home.title}
        </h2>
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
        <p className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-2">
          <LinkButton size="sm" href={localePath(locale, item.path)}>
            {t.home.open}
          </LinkButton>
          <Link className="link relative text-sm after:absolute after:-inset-3" href={localePath(locale, "/bookings")}>
            {t.home.all}
          </Link>
        </p>
      </div>
      {phase === "ongoing" ? null : (
        <Countdown to={item.startsAt} variant="board" className="mx-auto" onEnd={next.reload} />
      )}
    </section>
  );
}
