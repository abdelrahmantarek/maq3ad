"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { ErrorState } from "@/components/ui/error-state";
import { CalendarIcon, ClockIcon, MapPinIcon, SeatIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { ActionBar } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { zoneName } from "@/i18n/zones";
import { useNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill, plural } from "@/lib/text";
import { matchesApi, type MatchDetail, type SalesStatus } from "../api";
import { placeName, roundName } from "../domain/names";
import { canStillCancel, statusAt } from "../domain/sale";
import { isoOf } from "../domain/zoned";
import { useLatest, type Snapshot } from "../use-latest";
import { BackLink } from "./BackLink";
import { Fact } from "./Fact";
import { FaceOff } from "./FaceOff";
import { SaleState } from "./SaleState";

const never = () => () => undefined;

/**
 * Whether the page came with this in it, rather than being opened from another page of the
 * site: only then do the teams walk on. From a card of the match their crests travel instead.
 */
function useFirstPage(): boolean {
  const prerendered = useSyncExternalStore(never, () => false, () => true);
  const [first] = useState(prerendered);
  return first;
}

/** Everything about one match before choosing seats. `plan` is drawn on the server. */
export function MatchView({
  slug,
  snapshot,
  plan,
}: {
  slug: string;
  snapshot: Snapshot<MatchDetail> | null;
  plan: ReactNode;
}) {
  const t = useMessages("matches");
  const locale = useLocale();
  const now = useNow();
  const firstPage = useFirstPage();
  const { data: match, error, busy, reload } = useLatest(snapshot, () => matchesApi.getMatch(slug));

  if (!match) return error ? <ErrorState error={error} onRetry={reload} busy={busy} /> : <MatchSkeleton />;

  const status = statusAt(match, now);
  const { timeZone } = match.stadium;
  const when = (iso: string, format: "dateTimeLong" | "time" | "dateLong" = "dateTimeLong") => (
    <DateTime iso={iso} timeZone={timeZone} locale={locale} format={format} />
  );
  const gatesAt = isoOf(Date.parse(match.kickoffAt) - match.policy.gatesOpenHoursBefore * 3_600_000);
  const upcoming = status !== "finished" && status !== "cancelled";

  return (
    <div className="grid gap-6 md:gap-8 lg:gap-12">
      <div className="hidden md:-mb-6 md:grid lg:-mb-10">
        <BackLink href={localePath(locale, "/matches")}>{t.title}</BackLink>
      </div>
      <section className="grid gap-4 rounded-panel border border-line-soft bg-surface p-3 sm:px-8 md:gap-6 md:py-10">
        <p className="text-center text-sm text-muted">{roundName(match, locale, t)}</p>
        <FaceOff
          match={match}
          locale={locale}
          versus={fill(t.versus, { home: "", away: "" }).trim()}
          entrance={firstPage ? "load" : undefined}
        />
        <div className="mx-auto grid w-full max-w-88 gap-1.5 text-center md:gap-2">
          {upcoming ? (
            <>
              <p className="text-sm text-muted">{t.detail.kickoffIn}</p>
              <Countdown to={match.kickoffAt} variant="board" className="mx-auto" />
            </>
          ) : (
            <p className="font-bold">{t.status[status]}</p>
          )}
        </div>
        <dl className="mx-auto grid w-fit gap-y-2.5 text-sm md:flex md:flex-wrap md:justify-center md:gap-x-10 md:gap-y-4">
          <Fact icon={<CalendarIcon />} label={t.detail.when}>
            {when(match.kickoffAt)} {zoneName(timeZone, locale)}
          </Fact>
          <Fact icon={<MapPinIcon />} label={t.detail.where}>
            {placeName(match.stadium, locale, t)}
          </Fact>
          <Fact icon={<ClockIcon />} label={t.detail.gates}>
            {when(gatesAt, "time")}
          </Fact>
        </dl>
      </section>

      {/* No box of its own on a phone: the bar with the price sticks within the whole page then. */}
      <div className="max-md:contents md:grid md:gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="grid gap-6 md:gap-8">
          <section className="grid gap-3 md:gap-4">
            <div className="grid gap-1">
              <h2 className="text-2xl">{t.detail.categories}</h2>
              <p className="text-sm text-muted">{t.detail.categoriesIntro}</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 md:items-center md:gap-6">
              <ul className="grid divide-y divide-line-soft">
                {match.categories.map((category) => (
                  <li key={category.id} className="flex items-center gap-3 py-2 md:py-3">
                    <svg viewBox="0 0 12 12" aria-hidden="true" className="size-4 shrink-0">
                      <rect width="12" height="12" rx="3" fill={category.color} />
                    </svg>
                    <span className="grid flex-1">
                      <span className="font-bold">{category.name[locale]}</span>
                      {status === "onSale" ? (
                        <span className="text-xs text-muted">{plural(locale, category.seatsLeft, zeroed(t.seatsLeft, category.seatsLeft))}</span>
                      ) : null}
                    </span>
                    <Price minor={category.totalMinor} currency={match.currency} locale={locale} className="font-bold" />
                  </li>
                ))}
              </ul>
              {plan}
            </div>
          </section>

          <section className="grid gap-3 md:gap-4">
            <h2 className="text-2xl">{t.detail.rules}</h2>
            <ul className="grid gap-2.5 text-sm text-muted">
              <Rule icon={<SeatIcon />}>{plural(locale, match.policy.maxSeatsPerCustomer, t.detail.maxSeats)}</Rule>
              <Rule icon={<ClockIcon />}>{plural(locale, match.policy.holdMinutes, t.detail.holdMinutes)}</Rule>
              <Rule icon={<CalendarIcon />}>
                {now === null || canStillCancel(match.cancelDeadlineAt, now) ? (
                  <RichText
                    text={t.detail.cancelUntil}
                    values={{ deadline: when(match.cancelDeadlineAt), zone: zoneName(timeZone, locale) }}
                  />
                ) : (
                  t.detail.cancelClosed
                )}
              </Rule>
            </ul>
          </section>
        </div>

        <aside className="max-md:contents lg:sticky lg:top-[calc(var(--mq-header-h)+1.5rem)]">
          <ActionBar>
            <Card className="max-md:contents">
              <Buy match={match} status={status} />
            </Card>
          </ActionBar>
        </aside>
      </div>
    </div>
  );
}

/** The page's own shape, shown for the moment before the match is known. */
export function MatchSkeleton() {
  const common = useMessages("common");
  return (
    <div className="grid gap-6 md:gap-8 lg:gap-12">
      <div className="hidden md:-mb-6 md:grid lg:-mb-10">
        <BackLink href={localePath(useLocale(), "/matches")}>{common.nav.matches}</BackLink>
      </div>
      <LoadingRegion label={common.ui.loading} className="grid gap-6 md:gap-8">
        <Skeleton className="h-108 w-full rounded-panel md:h-112" />
        <Skeleton turn={1} className="h-96 w-full rounded-card" />
      </LoadingRegion>
    </div>
  );
}

/** The price and the way to the seats, or why there is none. */
function Buy({ match, status }: { match: MatchDetail; status: SalesStatus }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const path = localePath(locale, `/matches/${match.slug}/seats`);

  if (status !== "onSale") {
    return (
      <div className="grid gap-3">
        <div className="max-md:hidden">
          <SaleState match={match} status={status} />
        </div>
        <Notice>
          <RichText
            text={t.detail.states[status]}
            values={{
              date: (
                <DateTime iso={match.salesOpenAt} timeZone={match.stadium.timeZone} locale={locale} format="dateTimeLong" />
              ),
              zone: zoneName(match.stadium.timeZone, locale),
            }}
          />
        </Notice>
        <LinkButton href={localePath(locale, "/matches")} variant="secondary" block>
          {t.detail.others}
        </LinkButton>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:grid md:justify-stretch">
      <div className="grid">
        <p className="text-lg font-bold md:text-2xl">
          <RichText
            text={common.from}
            values={{ total: <Price minor={match.fromTotalMinor ?? 0} currency={match.currency} locale={locale} /> }}
          />
        </p>
        <p className="text-xs text-muted">{common.inclusive}</p>
        <p className="text-sm text-muted max-md:hidden">
          {plural(locale, match.seatsLeft ?? 0, zeroed(t.seatsLeft, match.seatsLeft ?? 0))}
        </p>
      </div>
      <LinkButton href={path} transitionTypes={["forward"]} icon={<SeatIcon />} className="md:min-h-13 md:text-lg">
        {t.detail.choose}
      </LinkButton>
      <Link href={`${path}?view=list`} transitionTypes={["forward"]} className="link text-center text-sm max-md:hidden">
        {t.detail.chooseFromList}
      </Link>
    </div>
  );
}

/** Languages without a "zero" form still say "none" for 0. */
function zeroed<T extends { zero: string; other: string }>(forms: T, n: number): T {
  return n === 0 ? { ...forms, other: forms.zero } : forms;
}

function Rule({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 text-accent-text">{icon}</span>
      <span>{children}</span>
    </li>
  );
}
