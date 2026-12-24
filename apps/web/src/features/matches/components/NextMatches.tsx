"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ArrowEndIcon, CalendarIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Ticket, TicketCut, TicketHeader } from "@/components/ui/ticket";
import { zoneName } from "@/i18n/zones";
import { useNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill } from "@/lib/text";
import { matchesApi, type MatchSummary } from "../api";
import { roundName } from "../domain/names";
import { statusAt } from "../domain/sale";
import { useLatest, type Snapshot } from "../use-latest";
import { FaceOff } from "./FaceOff";
import { MatchCard } from "./MatchCard";
import { SaleState } from "./SaleState";

/** A piece that rises when its group is scrolled to, in its turn (styles/motion.css). */
const rise = (turn: number) => ({ "data-reveal": "up", style: { "--i": turn } as CSSProperties });

export function NextMatches({ season }: { season: Snapshot<MatchSummary[]> | null }) {
  const t = useMessages("matches");
  const common = useMessages("common");
  const locale = useLocale();
  const now = useNow();
  const { data, error, busy, reload } = useLatest(season, async () => {
    return (await matchesApi.listMatches({ pageSize: 100 })).items;
  });

  if (!data) {
    return (
      <Section id="matches" title={t.home.title}>
        {error ? (
          <ErrorState error={error} onRetry={reload} busy={busy} />
        ) : (
          <LoadingRegion label={common.ui.loading}>
            <Skeleton className="h-108 w-full rounded-card md:h-120 lg:h-56" />
          </LoadingRegion>
        )}
      </Section>
    );
  }

  // Still to be played: a match that has begun is no longer the next one.
  const ahead = data.filter(
    (match) => match.salesStatus !== "cancelled" && (now === null || Date.parse(match.kickoffAt) > now),
  );
  const [next, ...later] = ahead;
  if (!next) {
    return (
      <Section id="matches" title={t.home.title}>
        <EmptyState icon={<CalendarIcon />} title={t.empty.noneTitle} headingLevel={3}>
          {t.empty.noneText}
        </EmptyState>
      </Section>
    );
  }
  const all = (
    <Link className="link inline-flex min-h-11 items-center gap-1.5 text-sm" href={localePath(locale, "/matches")}>
      {t.home.all}
      <ArrowEndIcon className="size-4" />
    </Link>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 md:gap-16">
      <section id="matches" aria-labelledby="next-match" className="grid gap-3">
        <Featured match={next} />
        {later.length > 0 ? null : <div className="justify-self-end">{all}</div>}
      </section>
      {later.length > 0 ? (
        <Section title={t.home.more} action={all} reveal>
          <ul className="grid gap-3 md:grid-cols-2 md:gap-5">
            {later.slice(0, 4).map((match, index) => (
              <li key={match.id} {...rise(index)}>
                <MatchCard match={match} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

/**
 * The ticket for the next match. Its green strip is the section's heading. From laptops up it
 * lies on its side: teams and countdown, then the stub with the price and the button.
 */
function Featured({ match }: { match: MatchSummary }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const status = statusAt(match, useNow());
  const { timeZone } = match.stadium;
  return (
    <Ticket
      as="article"
      data-reveal-group=""
      className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(15rem,auto)] lg:grid-rows-[auto_1fr]"
    >
      <TicketHeader className="lg:col-span-full lg:col-start-1 lg:row-start-1">
        <h2 id="next-match" className="text-sm">
          {t.home.title}
        </h2>
        <p className="font-normal text-green-muted">{roundName(match, locale, t)}</p>
      </TicketHeader>
      {/* The teams walk on from the sides: clipped, or they would widen a narrow page while they wait. */}
      <div className="grid items-center gap-3.5 overflow-x-clip px-3.5 pt-4 pb-4 md:gap-5 md:px-6 md:pt-5 md:pb-6 lg:col-start-1 lg:row-start-2 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8 lg:py-7">
        <div className="grid gap-2.5 md:gap-4">
          <FaceOff
            match={match}
            locale={locale}
            size="md"
            as="h3"
            entrance="reveal"
            beside
            versus={fill(t.versus, { home: "", away: "" }).trim()}
          />
          <p className="text-center text-sm text-muted" {...rise(4)}>
            <DateTime
              iso={match.kickoffAt}
              timeZone={timeZone}
              locale={locale}
              format="dateTimeLong"
              className="font-bold text-text"
            />{" "}
            {zoneName(timeZone, locale)}
            <span aria-hidden="true" className="max-sm:hidden"> · </span>
            <span className="max-sm:block">{match.stadium.name[locale]}</span>
          </p>
        </div>
        <div className="grid justify-items-center" {...rise(5)}>
          <Countdown to={match.kickoffAt} variant="board" />
        </div>
      </div>
      <TicketCut from="lg" className="lg:col-start-2 lg:row-span-2 lg:row-start-1" />
      <div
        className="grid content-center gap-2.5 p-3.5 sm:max-lg:grid-cols-[1fr_auto_auto] sm:max-lg:items-center md:gap-3 md:px-6 md:pt-5 md:pb-4 lg:col-start-3 lg:row-start-2 lg:py-6"
        {...rise(6)}
      >
        {status === "onSale" ? (
          <>
            {match.fromTotalMinor !== null ? (
              <p className="text-center text-sm text-muted sm:max-lg:text-start">
                <RichText
                  text={common.from}
                  values={{
                    total: (
                      <Price
                        minor={match.fromTotalMinor}
                        currency={match.currency}
                        locale={locale}
                        className="text-lg font-bold text-success"
                      />
                    ),
                  }}
                />{" "}
                {common.inclusive}
              </p>
            ) : null}
            <LinkButton href={localePath(locale, `/matches/${match.slug}/seats`)}>{t.detail.choose}</LinkButton>
          </>
        ) : (
          <div className="justify-self-center sm:max-lg:justify-self-start">
            <SaleState match={match} status={status} />
          </div>
        )}
        <LinkButton
          href={localePath(locale, `/matches/${match.slug}`)}
          transitionTypes={["forward"]}
          variant="secondary"
          className="sm:max-lg:col-start-3"
        >
          {t.home.details}
        </LinkButton>
      </div>
    </Ticket>
  );
}
