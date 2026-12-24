"use client";

import { onLight } from "@maq3ad/seatmap/core";
import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { ErrorState } from "@/components/ui/error-state";
import { ClockIcon, RefreshIcon, SeatIcon, TicketIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { ActionBar, Section } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { zoneName } from "@/i18n/zones";
import { useNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { plural } from "@/lib/text";
import { matchesApi, type MatchDetail, type SalesStatus } from "../api";
import { canStillCancel, statusAt } from "../domain/sale";
import { isoOf } from "../domain/zoned";
import { useLatest, type Snapshot } from "../use-latest";
import { BackLink } from "./BackLink";
import { MatchHead } from "./MatchHead";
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
  const common = useMessages("common").price;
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
    <div className="grid gap-4 md:gap-8 lg:gap-10">
      <div className="hidden md:-mb-6 md:grid lg:-mb-8">
        <BackLink href={localePath(locale, "/matches")}>{t.title}</BackLink>
      </div>
      <MatchHead
        match={match}
        counting={upcoming ? t.detail.kickoffIn : null}
        entrance={firstPage ? "load" : undefined}
      >
        {upcoming ? null : <p className="text-center font-bold">{t.status[status]}</p>}
      </MatchHead>

      {/* No box of its own on a phone: the bar with the price sticks within the whole page then. */}
      <div className="max-md:contents md:grid md:gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="grid gap-5 md:gap-10">
          <Section
            title={t.detail.categories}
            intro={<span className="max-md:hidden">{t.detail.categoriesIntro}</span>}
            action={<span className="text-xs text-muted md:hidden">{common.inclusive}</span>}
          >
            {/* The stadium stands beside its prices, so that both are seen at once; above them only
                where large text on a small phone leaves no room for the two. */}
            <Card padded={false} className="@container p-3 md:p-6">
              <div className="flex flex-col-reverse gap-3 @min-[16rem]:flex-row @min-[16rem]:items-center md:gap-8">
                <ul className="grid min-w-0 flex-1 divide-y divide-dashed divide-line">
                  {match.categories.map((category) => (
                    <li key={category.id} className="flex items-center gap-2 py-1 first:pt-0 last:pb-0 md:gap-3.5 md:py-3.5">
                      <CategoryIcon color={category.color} />
                      <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-2">
                        <span className="font-bold md:text-lg">{category.name[locale]}</span>
                        <Price
                          minor={category.totalMinor}
                          currency={match.currency}
                          locale={locale}
                          className="font-bold text-green md:justify-self-end md:text-xl"
                        />
                        {status === "onSale" ? (
                          <span className="text-xs text-muted max-md:col-span-2">
                            {plural(locale, category.seatsLeft, zeroed(t.seatsLeft, category.seatsLeft))}
                          </span>
                        ) : null}
                        <span className="col-start-2 hidden text-xs text-muted md:block">{common.short}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mx-auto w-[60%] shrink-0 empty:hidden @min-[16rem]:w-[30%] @min-[18rem]:w-[36%] md:w-[46%]!">{plan}</div>
              </div>
            </Card>
          </Section>

          <Section title={t.detail.rules}>
            <Card padded={false} className="px-3 md:px-6">
              <dl className="grid divide-y divide-dashed divide-line">
                <Rule icon={<RefreshIcon />} label={t.detail.cancelling}>
                  {now === null || canStillCancel(match.cancelDeadlineAt, now) ? (
                    <RichText
                      text={t.detail.cancelUntil}
                      values={{ deadline: when(match.cancelDeadlineAt), zone: zoneName(timeZone, locale) }}
                    />
                  ) : (
                    t.detail.cancelClosed
                  )}
                </Rule>
                <Rule icon={<TicketIcon />} label={t.detail.ticket}>
                  {t.detail.ticketText}
                </Rule>
                <Rule icon={<SeatIcon />} label={t.detail.seats}>
                  {plural(locale, match.policy.maxSeatsPerCustomer, t.detail.maxSeats)}{" "}
                  {plural(locale, match.policy.holdMinutes, t.detail.holdMinutes)}
                </Rule>
                <Rule icon={<ClockIcon />} label={t.detail.gates}>
                  {when(gatesAt, "time")} {zoneName(timeZone, locale)}
                </Rule>
              </dl>
            </Card>
          </Section>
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
    <div className="grid gap-4 md:gap-8 lg:gap-10">
      <div className="hidden md:-mb-6 md:grid lg:-mb-8">
        <BackLink href={localePath(useLocale(), "/matches")}>{common.nav.matches}</BackLink>
      </div>
      <LoadingRegion label={common.ui.loading} className="grid gap-4 md:gap-8">
        <Skeleton className="h-62 w-full rounded-card md:h-112" />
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

function Rule({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2.5 md:gap-3.5 md:py-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-text md:size-10.5 [&_svg]:size-4 md:[&_svg]:size-5">
        {icon}
      </span>
      <div>
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="text-sm font-bold md:text-base">{children}</dd>
      </div>
    </div>
  );
}

/** A seat in the colour the category has in the stadium, dark enough to stand on a pale tile of it. */
function CategoryIcon({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-xs md:size-11 md:rounded-control [&_svg]:size-4 md:[&_svg]:size-6"
      style={{ background: `color-mix(in srgb, ${onLight(color)} 22%, white)`, color: `color-mix(in srgb, ${onLight(color)} 85%, black)` }}
    >
      <SeatIcon />
    </span>
  );
}
