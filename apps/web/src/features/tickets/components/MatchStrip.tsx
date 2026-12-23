"use client";

import { DateTime } from "@/components/ui/date-time";
import type { MatchSummary } from "@/features/matches/api";
import { TeamCrest } from "@/features/matches/components/TeamCrest";
import { matchName, placeName } from "@/features/matches/domain/names";
import { useLocale, useMessages } from "@/lib/messages";

/** Which match this is about, in three short lines. */
export function MatchStrip({ match }: { match: MatchSummary }) {
  const t = useMessages("matches");
  const locale = useLocale();
  const { stadium } = match;
  return (
    <div className="flex items-center gap-4">
      <div className="flex shrink-0 -space-x-2 rtl:space-x-reverse" aria-hidden="true">
        <TeamCrest team={match.home} locale={locale} className="size-11" />
        <TeamCrest team={match.away} locale={locale} className="size-11" />
      </div>
      <div className="grid min-w-0 gap-0.5 text-sm">
        <p className="text-base font-bold">{matchName(match, locale, t)}</p>
        <p className="text-muted">
          <DateTime iso={match.kickoffAt} timeZone={stadium.timeZone} locale={locale} format="dateTimeLong" showZone />
        </p>
        <p className="text-muted">{placeName(stadium, locale, t)}</p>
      </div>
    </div>
  );
}
