"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { CalendarIcon, MapPinIcon, TrophyIcon } from "@/components/ui/icons";
import { TicketCut } from "@/components/ui/ticket";
import { zoneName } from "@/i18n/zones";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import type { MatchSummary } from "../api/types";
import { placeName, roundName } from "../domain/names";
import { FaceOff } from "./FaceOff";

const iconLook = "me-1 inline size-3.5 align-[-0.125rem] text-accent-bright md:size-4.5 md:align-[-0.25rem]";

/**
 * Who plays whom, when and where, on top of the match's own page and of a booking for it. Short
 * enough on a phone for what the page is about to be on the first screen as well.
 */
export function MatchHead({
  match,
  counting = null,
  round = true,
  entrance,
  children,
}: {
  match: MatchSummary;
  /** Says what is being counted down to the kick-off; null shows no countdown. */
  counting?: string | null;
  /** The competition under the place. Without it a phone has room for one thing more below. */
  round?: boolean;
  entrance?: "load";
  /** Above the teams: the state of a booking. */
  children?: ReactNode;
}) {
  const t = useMessages("matches");
  const locale = useLocale();
  const { stadium, kickoffAt } = match;
  return (
    <Card as="section" padded={false} className="grid grid-cols-1 gap-2.5 p-3 md:gap-6 md:px-8 md:py-8">
      {children}
      <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted md:text-sm">
        <Badge icon={<CalendarIcon className="size-3.5 md:size-4.5" />} className="whitespace-normal! md:min-h-9 md:px-4.5 md:text-sm">
          <DateTime iso={kickoffAt} timeZone={stadium.timeZone} locale={locale} format="dateTimeLong" />
        </Badge>
        {zoneName(stadium.timeZone, locale)}
      </p>
      <div className="mx-auto w-full max-w-180">
        <FaceOff match={match} locale={locale} versus={fill(t.versus, { home: "", away: "" }).trim()} entrance={entrance} />
      </div>
      <TicketCut className="[--mq-cut-inset:0rem]" />
      <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 text-center text-sm text-muted md:gap-x-6 md:text-base">
        <span>
          <MapPinIcon className={iconLook} />
          {placeName(stadium, locale, t)}
        </span>
        {round ? (
          <span>
            <TrophyIcon className={iconLook} />
            {roundName(match, locale, t)}
          </span>
        ) : null}
      </p>
      {counting ? (
        // One line on a phone, unless its text is large: what is counted, and the count.
        <div className="mx-auto flex w-full max-w-88 flex-wrap items-center gap-x-3 gap-y-2 md:grid md:text-center">
          <p className="min-w-18 flex-1 text-sm text-muted">{counting}</p>
          <div className="w-44 max-w-full md:w-full">
            <Countdown key={kickoffAt} to={kickoffAt} variant="board" className="md:mx-auto" />
          </div>
        </div>
      ) : null}
    </Card>
  );
}
