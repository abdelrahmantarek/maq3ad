"use client";

import type { CSSProperties } from "react";
import { NoneInCity } from "@/components/shell/none-in-city";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { GoOn } from "@/components/ui/go-on";
import { CalendarIcon, ClockIcon, MapPinIcon } from "@/components/ui/icons";
import { Section, SectionLink } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Ticket, TicketCut } from "@/components/ui/ticket";
import { zoneName } from "@/i18n/zones";
import { useCity } from "@/lib/city";
import { inCity } from "@/lib/city-of";
import { useNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill } from "@/lib/text";
import { matchesApi, type MatchSummary } from "../api";
import { placeName } from "../domain/names";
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
  const city = useCity();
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
            <Skeleton className="h-50 w-full rounded-card md:h-84 lg:h-66" />
          </LoadingRegion>
        )}
      </Section>
    );
  }

  // Still to be played: a match that has begun is no longer the next one.
  const ahead = data.filter(
    (match) => match.salesStatus !== "cancelled" && (now === null || Date.parse(match.kickoffAt) > now),
  );
  const [next, ...later] = ahead.filter((match) => inCity(match.stadium.city, city));
  if (!next) {
    const elsewhere = city !== null && ahead.length > 0;
    return (
      <Section id="matches" title={t.home.title}>
        {elsewhere ? (
          <NoneInCity city={city} of="matches" headingLevel={3} />
        ) : (
          <EmptyState icon={<CalendarIcon />} title={t.empty.noneTitle} headingLevel={3}>
            {t.empty.noneText}
          </EmptyState>
        )}
      </Section>
    );
  }
  const all = localePath(locale, "/matches");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5.5 md:gap-14">
      <Section id="matches" title={t.home.title} reveal action={<SectionLink href={all}>{t.home.show}</SectionLink>}>
        <Featured match={next} />
      </Section>
      {later.length > 0 ? (
        <Section title={t.home.more} reveal action={<SectionLink href={all}>{t.home.all}</SectionLink>}>
          <ul className="grid gap-2.5 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
            {later.slice(0, 3).map((match, index) => (
              <li key={match.id} className="md:max-lg:last:odd:hidden" {...rise(index)}>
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
 * The next match. From laptops up it lies on its side: the teams and the countdown, then the
 * stub with the time, the place, the price and the button.
 */
function Featured({ match }: { match: MatchSummary }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const status = statusAt(match, useNow());
  const { timeZone } = match.stadium;
  return (
    <Ticket as="article" data-reveal-group="" className="lg:flex-row">
      {/* The teams walk on from the sides: clipped, or they would widen a narrow page while they wait. */}
      <div className="grid gap-2.5 overflow-x-clip p-3 md:gap-6 md:p-6 lg:flex-1 lg:content-center">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge>{match.competition.name[locale]}</Badge>
          <DateTime
            iso={match.kickoffAt}
            timeZone={timeZone}
            locale={locale}
            format="dateLong"
            className="text-xs text-muted md:text-sm"
          />
        </div>
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <FaceOff
            match={match}
            locale={locale}
            size="md"
            as="h3"
            entrance="reveal"
            versus={fill(t.versus, { home: "", away: "" }).trim()}
          />
          <div className="hidden justify-items-center md:grid" {...rise(5)}>
            <Countdown to={match.kickoffAt} variant="board" />
          </div>
        </div>
      </div>
      <TicketCut from="lg" />
      <div className="grid gap-2.5 p-3 pt-2.5 md:gap-3 md:p-6 md:pt-5 lg:w-88 lg:content-center lg:gap-4 lg:pt-6" {...rise(6)}>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-0.5 text-center text-xs text-muted md:text-sm lg:grid lg:justify-start lg:gap-1.5 lg:text-start">
          <span>
            <ClockIcon className="me-1 inline size-3.5 align-[-0.125rem] md:size-4 md:align-[-0.1875rem] text-accent-bright" />
            <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="time" />{" "}
            {zoneName(timeZone, locale)}
          </span>
          <span>
            <MapPinIcon className="me-1 inline size-3.5 align-[-0.125rem] md:size-4 md:align-[-0.1875rem] text-accent-bright" />
            {placeName(match.stadium, locale, t)}
          </span>
          {status === "onSale" && match.fromTotalMinor !== null ? (
            <span>
              <RichText
                text={common.from}
                values={{
                  total: (
                    <Price
                      minor={match.fromTotalMinor}
                      currency={match.currency}
                      locale={locale}
                      className="text-lg font-bold text-success lg:text-2xl"
                    />
                  ),
                }}
              />{" "}
              {common.short}
            </span>
          ) : null}
        </div>
        {status === "onSale" ? (
          <LinkButton size="lg" block href={localePath(locale, `/matches/${match.slug}`)} transitionTypes={["forward"]}>
            {t.home.book}
            <GoOn />
          </LinkButton>
        ) : (
          <>
            <div className="justify-self-center lg:justify-self-start">
              <SaleState match={match} status={status} />
            </div>
            <LinkButton
              variant="secondary"
              block
              href={localePath(locale, `/matches/${match.slug}`)}
              transitionTypes={["forward"]}
            >
              {t.home.details}
            </LinkButton>
          </>
        )}
      </div>
    </Ticket>
  );
}
