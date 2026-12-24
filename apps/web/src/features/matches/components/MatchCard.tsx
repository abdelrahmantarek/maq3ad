"use client";

import { CardLink } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { Shared } from "@/components/ui/page-transition";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { TicketCut } from "@/components/ui/ticket";
import { useNow } from "@/lib/clock";
import { formatInstant } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill } from "@/lib/text";
import type { MatchSummary, Team } from "../api/types";
import { roundName } from "../domain/names";
import { statusAt } from "../domain/sale";
import { SaleState } from "./SaleState";
import { TeamCrest } from "./TeamCrest";

/** One match in a list, as a ticket: when and who, then the stub: what a seat costs or why none can be had. */
export function MatchCard({ match, headingLevel = 3 }: { match: MatchSummary; headingLevel?: 2 | 3 }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const status = statusAt(match, useNow());
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const { timeZone } = match.stadium;

  return (
    <CardLink
      href={localePath(locale, `/matches/${match.slug}`)}
      padded={false}
      className="@container flex h-full flex-col"
    >
      <div className="flex flex-1 flex-col @min-[36rem]:flex-row">
        {/* The date stands beside the teams, or over them where large text leaves too little room. */}
        <div className="flex flex-1 flex-wrap items-center gap-x-3.5 gap-y-2.5 p-3.5 md:gap-x-4 md:gap-y-3 md:p-4">
          <div className="grid min-w-17 flex-[1_0_auto] content-center justify-items-center gap-0.5 self-stretch rounded-control border border-line bg-card px-2 py-1.5 text-center md:py-2.5">
            <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="weekday" className="text-xs text-muted" />
            <span aria-hidden="true" className="text-sm font-bold">
              {formatInstant(match.kickoffAt, timeZone, locale, "dayMonth")}
            </span>
            <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="time" className="text-xs whitespace-nowrap" />
          </div>
          <div className="grid flex-[999_1_9rem] content-center gap-1 md:gap-1.5">
            <p className="text-xs text-muted">{roundName(match, locale, t)}</p>
            <Heading className="grid gap-1 text-base md:gap-1.5">
              <TeamLine team={match.home} shared={`home-${match.slug}`} />
              <span className="sr-only">{fill(t.versus, { home: "", away: "" })}</span>
              <TeamLine team={match.away} shared={`away-${match.slug}`} />
            </Heading>
          </div>
        </div>
        <TicketCut className="@min-[36rem]:cut-y" />
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3.5 py-2.5 md:px-4 md:py-3 @min-[36rem]:min-w-44 @min-[36rem]:flex-col @min-[36rem]:items-center @min-[36rem]:justify-center">
          {status === "onSale" && match.fromTotalMinor !== null ? (
            <>
              <p className="text-sm text-muted">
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
                />
              </p>
              <p className="text-xs text-muted">{common.inclusive}</p>
            </>
          ) : (
            <SaleState match={match} status={status} />
          )}
        </div>
      </div>
    </CardLink>
  );
}

function TeamLine({ team, shared }: { team: Team; shared: string }) {
  const locale = useLocale();
  return (
    <span className="flex items-center gap-2.5 leading-snug">
      <Shared name={shared}>
        <TeamCrest team={team} locale={locale} className="size-6 md:size-7" />
      </Shared>
      <span className="min-w-0">{team.name[locale]}</span>
    </span>
  );
}
