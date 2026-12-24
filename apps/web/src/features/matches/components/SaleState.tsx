"use client";

import { StatusPill, type Tone } from "@/components/ui/badge";
import { DateTime } from "@/components/ui/date-time";
import { RichText } from "@/components/ui/rich-text";
import { useLocale, useMessages } from "@/lib/messages";
import type { MatchSummary, SalesStatus } from "../api/types";

const tones: Record<SalesStatus, Tone> = {
  scheduled: "info",
  onSale: "success",
  soldOut: "neutral",
  closed: "neutral",
  finished: "neutral",
  cancelled: "danger",
};

export function SalePill({ status }: { status: SalesStatus }) {
  const t = useMessages("matches").status;
  return <StatusPill tone={tones[status]}>{t[status]}</StatusPill>;
}

/** For a sale that has not begun: from when. */
export function OpensOn({ match }: { match: MatchSummary }) {
  const t = useMessages("matches");
  const locale = useLocale();
  return (
    <span className="text-xs text-muted md:text-sm">
      <RichText
        text={t.opensOn}
        values={{
          date: (
            <DateTime iso={match.salesOpenAt} timeZone={match.stadium.timeZone} locale={locale} format="dayMonth" />
          ),
        }}
      />
    </span>
  );
}

/** Whether seats can be bought, in words; for a sale that has not begun, from when. */
export function SaleState({ match, status }: { match: MatchSummary; status: SalesStatus }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <SalePill status={status} />
      {status === "scheduled" ? <OpensOn match={match} /> : null}
    </span>
  );
}
