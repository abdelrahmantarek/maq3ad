"use client";

import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { Button } from "@/components/ui/button";
import { GoOn } from "@/components/ui/go-on";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { Segmented } from "@/components/ui/segmented";
import { zoneName } from "@/i18n/zones";
import { formatDay, formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import type { PitchDetail, Slot } from "../api";
import { cancelDeadline } from "../domain/booking";
import { selectionTotal } from "../domain/selection";
import { useLabels } from "../hooks/use-labels";

export type BookingSummaryProps = {
  pitch: PitchDetail;
  date: string | null;
  /** The chosen hours, in order; empty before the visitor picks one. */
  slots: Slot[];
  /** How many hours can follow the chosen start. */
  longest: number;
  now: number;
  onCount: (count: number) => void;
  onBook: () => void;
  busy: boolean;
  /** Why the last press did not book it, when the same press can still do it. */
  problem: string | null;
};

/** What the visitor is about to book, its total and until when it can be cancelled. */
export function BookingSummary({ pitch, date, slots, longest, now, onCount, onBook, busy, problem }: BookingSummaryProps) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const zone = pitch.facility.timeZone;
  const labels = useLabels(zone);
  const first = slots[0];
  const last = slots.at(-1);

  if (!first || !last || !date) return <p className="text-sm text-muted">{t.summary.empty}</p>;

  const total = selectionTotal(slots);
  const deadline = cancelDeadline(first.startsAt, pitch.policy);
  const lengths = Array.from({ length: pitch.maxSlots }, (_, index) => index + 1);

  return (
    <div className="arrive grid gap-3 md:gap-4">
      <div className="grid gap-0.5">
        <p className="font-bold">{formatDay(date, locale, "dateLong")}</p>
        <p>
          {labels.range(first.startsAt, last.endsAt)}
          <span className="text-sm text-muted"> {zoneName(zone, locale)}</span>
        </p>
      </div>

      <div className="grid gap-1.5">
        <p className="text-sm font-bold">{t.summary.duration}</p>
        <Segmented
          block
          label={t.summary.duration}
          value={String(slots.length)}
          onChange={(value) => onCount(Number(value))}
          options={lengths.map((hours) => ({
            value: String(hours),
            disabled: hours > longest,
            label: (
              <>
                <span aria-hidden="true">{formatNumber(hours, locale)}</span>
                <span className="sr-only">{plural(locale, hours, t.hours)}</span>
              </>
            ),
          }))}
        />
        {longest < pitch.maxSlots ? <p className="text-xs text-muted">{t.summary.durationUnavailable}</p> : null}
      </div>

      <div className="grid gap-2 border-t border-dashed border-line pt-3">
        {slots.length > 1 ? (
          <ul aria-label={t.summary.lines} className="grid gap-1 text-sm text-muted">
            {slots.map((slot) => (
              <li key={slot.startsAt} className="flex items-baseline justify-between gap-4">
                <span>
                  {labels.time(slot.startsAt)}
                  {slot.peak ? <span className="text-xs font-bold text-warn"> {t.schedule.peak}</span> : null}
                </span>
                <Price minor={slot.totalMinor} currency={pitch.currency} locale={locale} />
              </li>
            ))}
          </ul>
        ) : null}
        <p aria-live="polite" className="relative flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="font-bold">{t.summary.total}</span>
          <span aria-hidden="true">
            <Price rolling minor={total} currency={pitch.currency} locale={locale} className="text-2xl font-bold text-success" />
          </span>
          {/* What is read out is plain text: rolling digits are a picture to a screen reader. */}
          <span className="sr-only">
            <Price minor={total} currency={pitch.currency} locale={locale} />
          </span>
          <span className="w-full text-xs text-muted">{t.summary.feeIncluded}</span>
        </p>
      </div>

      <CancellationNotice
        kind="pitch"
        totalMinor={total}
        currency={pitch.currency}
        deadline={deadline}
        timeZone={zone}
        cancellable={Date.parse(deadline) > now}
        hoursBefore={pitch.policy.cancelUntilHoursBefore}
      />

      {/* Phones have the same button in the bar at the bottom of the screen, and this above it. */}
      {problem ? (
        <Notice tone="danger" live className="max-md:hidden">
          {problem}
        </Notice>
      ) : null}
      <Button size="lg" block busy={busy} onClick={onBook} className="max-md:hidden">
        {busy ? t.summary.booking : t.summary.book}
        {busy ? null : <GoOn />}
      </Button>
      <p className="text-xs text-muted">
        {fill(t.summary.holdNote, { minutes: formatNumber(pitch.policy.holdMinutes, locale) })}
      </p>
    </div>
  );
}
