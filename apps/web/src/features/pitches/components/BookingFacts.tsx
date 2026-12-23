"use client";

import type { ReactNode } from "react";
import { PriceSummary } from "@/components/booking/price-summary";
import { zoneName } from "@/i18n/zones";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import type { PitchBooking } from "../api";
import { useLabels } from "../hooks/use-labels";

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd>{children}</dd>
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

/** The booking's hours and totals, exactly as the server priced them. */
export function BookingPrice({ booking, title }: { booking: PitchBooking; title: string }) {
  const t = useMessages("pitches").schedule;
  const labels = useLabels(booking.timeZone);
  return (
    <PriceSummary
      title={title}
      pricing={booking.pricing}
      lines={booking.lines.map((line) => ({
        key: line.startsAt,
        label: labels.time(line.startsAt),
        detail: line.peak ? t.peak : undefined,
        totalMinor: line.totalMinor,
      }))}
    />
  );
}
