"use client";

import type { ReactNode } from "react";
import { Price } from "@/components/ui/price";
import { zoneName } from "@/i18n/zones";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import type { PitchBooking } from "../api";
import { useLabels } from "../hooks/use-labels";

/** Name and value on one line, and a dashed line before the next. */
export function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-dashed border-line py-2 md:py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-end font-bold">{children}</dd>
    </div>
  );
}

/** Day, hours and clock of a booking, worded the same on every screen. */
export function BookingTime({ booking }: { booking: PitchBooking }) {
  const locale = useLocale();
  const labels = useLabels(booking.timeZone);
  return (
    <>
      <span className="block font-bold">{formatDay(labels.dayOf(booking.startsAt), locale, "dateLong")}</span>
      <span className="block">
        {labels.range(booking.startsAt, booking.endsAt)}{" "}
        <span className="text-sm text-muted">{zoneName(booking.timeZone, locale)}</span>
      </span>
    </>
  );
}

/**
 * What was booked, row by row (`children`), then its hours and its total exactly as the server
 * priced them: nothing is added up here.
 */
export function BookingRows({
  booking,
  priced = true,
  children,
}: {
  booking: PitchBooking;
  /** False for a booking that never came about: it cost nothing. */
  priced?: boolean;
  children: ReactNode;
}) {
  const locale = useLocale();
  const t = useMessages("common").price;
  const { peak } = useMessages("pitches").schedule;
  const labels = useLabels(booking.timeZone);
  const { totalMinor, subtotalMinor, feesMinor, currency } = booking.pricing;
  if (!priced) return <dl className="-mb-2 *:last:border-b-0">{children}</dl>;
  return (
    <div className="grid gap-0.5">
      <dl>
        {children}
        {booking.lines.map((line) => (
          <Row
            key={line.startsAt}
            label={
              <>
                {labels.time(line.startsAt)}
                {line.peak ? <span className="text-xs font-bold text-warn"> {peak}</span> : null}
              </>
            }
          >
            <Price minor={line.totalMinor} currency={currency} locale={locale} />
          </Row>
        ))}
        <div className="flex items-baseline justify-between gap-4 pt-2.5 md:pt-3.5">
          <dt className="font-bold">{t.total}</dt>
          <dd data-total="" className="text-3xl leading-tight font-bold text-success md:text-2xl">
            <Price minor={totalMinor} currency={currency} locale={locale} />
          </dd>
        </div>
      </dl>
      <p className="flex flex-wrap justify-between gap-x-4 text-xs text-muted">
        <span>
          {t.subtotal} <Price minor={subtotalMinor} currency={currency} locale={locale} />
        </span>
        <span>
          {t.fees} <Price minor={feesMinor} currency={currency} locale={locale} />
        </span>
      </p>
    </div>
  );
}
