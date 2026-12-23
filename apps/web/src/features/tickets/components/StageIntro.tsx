"use client";

import type { ReactNode } from "react";
import { DateTime } from "@/components/ui/date-time";
import { Spinner } from "@/components/ui/spinner";
import type { MatchSummary } from "@/features/matches/api";
import { matchName, placeName } from "@/features/matches/domain/names";
import { useLocale, useMessages } from "@/lib/messages";

/**
 * What is there to see before the stadium: it comes with the page itself, while the 3D code
 * is still on its way over a slow connection. `plan` is drawn on the server.
 */
export function StageIntro({ match, plan }: { match: MatchSummary; plan: ReactNode }) {
  const names = useMessages("matches");
  const t = useMessages("tickets").seats;
  const locale = useLocale();
  const { stadium } = match;
  return (
    <div className="flex h-full max-w-sm flex-col items-center justify-center gap-5 p-4 text-center">
      <div className="grid shrink-0 gap-2">
        <p className="text-3xl font-bold text-balance text-text">{matchName(match, locale, names)}</p>
        <p className="text-sm">
          <DateTime iso={match.kickoffAt} timeZone={stadium.timeZone} locale={locale} format="dateTimeLong" showZone />
        </p>
        <p className="text-sm">{placeName(stadium, locale, names)}</p>
      </div>
      {/* Gives way first when the screen is low or the text is large. */}
      <div aria-hidden="true" className="flex min-h-0 max-w-full shrink basis-54 justify-center opacity-60 [&>svg]:h-full [&>svg]:w-auto [&>svg]:max-w-full">
        {plan}
      </div>
      <p role="status" className="flex shrink-0 items-center gap-2.5 text-sm">
        <Spinner className="text-accent-text" />
        {t.loading}
      </p>
    </div>
  );
}
