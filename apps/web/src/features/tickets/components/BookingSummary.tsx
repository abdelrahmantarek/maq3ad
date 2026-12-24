"use client";

import type { ReactNode } from "react";
import { Price } from "@/components/ui/price";
import type { MatchCategory } from "@/features/matches/api";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import type { Pricing, SeatLine } from "../api";
import { seatText } from "../domain/seats";

/* The page's own margins are small on a phone, so its rows are close; a desk has the room of a printed form. */
const ruled = "grid divide-y divide-dashed divide-line";
const row = "flex items-baseline justify-between gap-4 py-2 md:py-3";

/** What something is on one side and the thing itself on the other, over a dashed line. */
export function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cx(ruled, className)}>{children}</dl>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={row}>
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-end font-bold">{children}</dd>
    </div>
  );
}

/**
 * The seats with what each costs, and the total. Every figure comes from the API and nothing is
 * added up here: lines and total include the fee, and its share is said in small print.
 */
export function SeatsAndTotal({
  seats,
  pricing,
  categories,
}: {
  seats: readonly SeatLine[];
  pricing: Pricing;
  categories?: readonly MatchCategory[];
}) {
  const { seatLine } = useMessages("tickets");
  const t = useMessages("common").price;
  const locale = useLocale();
  const { currency } = pricing;
  return (
    <>
      <ul className={ruled}>
        {seats.map((line) => {
          const category = categories?.find((item) => item.id === line.categoryId)?.name[locale];
          return (
            <li key={line.seat} className={row}>
              <span>
                {seatText(seatLine, line, locale)}
                {category ? <span className="block text-xs text-muted md:text-sm">{category}</span> : null}
              </span>
              <Price minor={line.totalMinor} currency={currency} locale={locale} className="font-bold" />
            </li>
          );
        })}
      </ul>
      <dl className="grid gap-0.5 pt-2.5 md:pt-4">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-lg text-muted">{t.total}</dt>
          <dd className="text-2xl font-bold text-green">
            <Price minor={pricing.totalMinor} currency={currency} locale={locale} />
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4 text-xs text-muted">
          <dt>
            {t.subtotal} <Price minor={pricing.subtotalMinor} currency={currency} locale={locale} />
          </dt>
          <dd>
            {t.fees} <Price minor={pricing.feesMinor} currency={currency} locale={locale} />
          </dd>
        </div>
      </dl>
    </>
  );
}
