"use client";

import type { CSSProperties } from "react";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CalendarIcon } from "@/components/ui/icons";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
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
  const now = useNow();
  const { data, error, busy, reload } = useLatest(season, async () => {
    return (await matchesApi.listMatches({ pageSize: 100 })).items;
  });

  if (!data) {
    if (error) return <ErrorState error={error} onRetry={reload} busy={busy} />;
    return (
      <LoadingRegion label={common.ui.loading}>
        <Skeleton className="h-96 w-full rounded-panel" />
      </LoadingRegion>
    );
  }

  // Still to be played: a match that has begun is no longer the next one.
  const ahead = data.filter(
    (match) => match.salesStatus !== "cancelled" && (now === null || Date.parse(match.kickoffAt) > now),
  );
  const [next, ...later] = ahead;
  if (!next) {
    return (
      <EmptyState icon={<CalendarIcon />} title={t.empty.noneTitle} headingLevel={3}>
        {t.empty.noneText}
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-6">
      <Featured match={next} />
      {later.length > 0 ? (
        <>
          <h3 className="text-lg text-muted" data-reveal="up">
            {t.home.more}
          </h3>
          <ul className="-mt-2 grid gap-3 md:grid-cols-2">
            {later.slice(0, 4).map((match, index) => (
              <li key={match.id} {...rise(index)}>
                <MatchCard match={match} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function Featured({ match }: { match: MatchSummary }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const status = statusAt(match, useNow());
  const { timeZone } = match.stadium;
  const details = localePath(locale, `/matches/${match.slug}`);
  return (
    <article
      data-reveal-group=""
      className="grid gap-6 rounded-panel border border-line-soft bg-surface px-4 py-6 sm:px-8 sm:py-8 lg:grid-cols-[1fr_20rem] lg:items-center lg:gap-12"
    >
      <div className="grid gap-5">
        <p className="text-center text-sm text-muted" {...rise(0)}>
          {roundName(match, locale, t)}
        </p>
        <FaceOff
          match={match}
          locale={locale}
          as="h3"
          entrance="reveal"
          versus={fill(t.versus, { home: "", away: "" }).trim()}
        />
        <p className="text-center text-sm" {...rise(4)}>
          <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="dateTimeLong" className="font-bold" />{" "}
          <span className="text-muted">{zoneName(timeZone, locale)}</span>
        </p>
      </div>
      <div className="grid justify-items-center gap-5 lg:justify-items-stretch" {...rise(5)}>
        <Countdown to={match.kickoffAt} variant="board" />
        <div className="grid w-full max-w-88 gap-3">
          {status === "onSale" ? (
            <>
              <LinkButton href={localePath(locale, `/matches/${match.slug}/seats`)} size="lg" block>
                {t.detail.choose}
              </LinkButton>
              {match.fromTotalMinor !== null ? (
                <p className="text-center text-sm text-muted">
                  <RichText
                    text={common.from}
                    values={{
                      total: (
                        <Price minor={match.fromTotalMinor} currency={match.currency} locale={locale} className="font-bold text-text" />
                      ),
                    }}
                  />{" "}
                  {common.inclusive}
                </p>
              ) : null}
            </>
          ) : (
            <div className="justify-self-center">
              <SaleState match={match} status={status} />
            </div>
          )}
          <LinkButton href={details} transitionTypes={["forward"]} variant="secondary" block>
            {t.home.details}
          </LinkButton>
        </div>
      </div>
    </article>
  );
}
