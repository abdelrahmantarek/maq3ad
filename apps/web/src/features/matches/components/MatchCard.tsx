"use client";

import { CardLink } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { Shared } from "@/components/ui/page-transition";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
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

/** One match in a list: when, who, and what a seat costs or why none can be had. */
export function MatchCard({ match, headingLevel = 3 }: { match: MatchSummary; headingLevel?: 2 | 3 }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const status = statusAt(match, useNow());
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const { timeZone } = match.stadium;

  return (
    <CardLink href={localePath(locale, `/matches/${match.slug}`)} padded={false} className="@container h-full">
      <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 p-4 @min-[36rem]:grid-cols-[auto_1fr_auto] @min-[36rem]:items-center @min-[36rem]:gap-x-6">
        <div className="grid min-w-17 content-start justify-items-center gap-0.5 rounded-seat bg-surface-2 px-2 py-2.5 text-center group-hover:bg-surface-3">
          <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="weekday" className="text-xs text-muted" />
          <span aria-hidden="true" className="text-sm font-bold">
            {formatInstant(match.kickoffAt, timeZone, locale, "dayMonth")}
          </span>
          <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="time" className="text-xs whitespace-nowrap" />
        </div>
        <div className="grid content-center gap-1.5">
          <p className="text-xs text-muted">{roundName(match, locale, t)}</p>
          <Heading className="grid gap-1.5 text-base">
            <TeamLine team={match.home} shared={`home-${match.slug}`} />
            <span className="sr-only">{fill(t.versus, { home: "", away: "" })}</span>
            <TeamLine team={match.away} shared={`away-${match.slug}`} />
          </Heading>
        </div>
        <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line-soft pt-3 @min-[36rem]:col-span-1 @min-[36rem]:grid @min-[36rem]:justify-items-end @min-[36rem]:border-0 @min-[36rem]:pt-0">
          {status === "onSale" && match.fromTotalMinor !== null ? (
            <>
              <p className="font-bold">
                <RichText
                  text={common.from}
                  values={{ total: <Price minor={match.fromTotalMinor} currency={match.currency} locale={locale} /> }}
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
        <TeamCrest team={team} locale={locale} className="size-7" />
      </Shared>
      <span className="min-w-0">{team.name[locale]}</span>
    </span>
  );
}
