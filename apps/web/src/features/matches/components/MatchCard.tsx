"use client";

import { Badge } from "@/components/ui/badge";
import { CardLink } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { CalendarIcon, ChevronEndIcon, MapPinIcon } from "@/components/ui/icons";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { TicketCut } from "@/components/ui/ticket";
import { useNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill } from "@/lib/text";
import type { MatchSummary } from "../api/types";
import { placeName } from "../domain/names";
import { statusAt } from "../domain/sale";
import { FaceOff } from "./FaceOff";
import { OpensOn, SalePill } from "./SaleState";

/** One match in a list: which round, who, when and where, and what a seat costs or why none can be had. */
export function MatchCard({ match, headingLevel = 3 }: { match: MatchSummary; headingLevel?: 2 | 3 }) {
  const t = useMessages("matches");
  const common = useMessages("common").price;
  const locale = useLocale();
  const status = statusAt(match, useNow());
  const { timeZone } = match.stadium;
  const open = status === "onSale";

  return (
    <CardLink
      href={localePath(locale, `/matches/${match.slug}`)}
      padded={false}
      className="flex h-full flex-col gap-2 p-3 md:gap-3.5 md:px-5 md:py-4.5"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <Badge>{match.competition.name[locale]}</Badge>
        <SalePill status={status} />
      </span>
      <FaceOff
        match={match}
        locale={locale}
        size="sm"
        as={headingLevel === 2 ? "h2" : "h3"}
        versus={fill(t.versus, { home: "", away: "" }).trim()}
      />
      <TicketCut className="[--mq-cut-inset:0rem]" />
      <span className="grid justify-items-center gap-0.5 text-center text-xs text-muted md:text-sm">
        <span>
          <CalendarIcon className="me-1 inline size-3.5 align-[-0.125rem] md:size-4 md:align-[-0.1875rem] text-accent-bright" />
          <DateTime iso={match.kickoffAt} timeZone={timeZone} locale={locale} format="dateTime" />
        </span>
        <span>
          <MapPinIcon className="me-1 inline size-3.5 align-[-0.125rem] md:size-4 md:align-[-0.1875rem] text-accent-bright" />
          {placeName(match.stadium, locale, t)}
        </span>
      </span>
      <span className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {open && match.fromTotalMinor !== null ? (
          <span className="text-xs text-muted md:text-sm">
            <RichText
              text={common.from}
              values={{
                total: (
                  <Price
                    minor={match.fromTotalMinor}
                    currency={match.currency}
                    locale={locale}
                    className="text-xl font-bold text-success"
                  />
                ),
              }}
            />{" "}
            {common.short}
          </span>
        ) : status === "scheduled" ? (
          <OpensOn match={match} />
        ) : null}
        <span className="ms-auto inline-flex items-center gap-1 text-sm font-bold text-green">
          {open ? t.card.choose : t.card.details}
          <ChevronEndIcon className="size-3.5 md:size-4 transition-transform duration-(--mq-base) group-hover:translate-x-[calc(0.1875rem*var(--mq-dir))]" />
        </span>
      </span>
    </CardLink>
  );
}
