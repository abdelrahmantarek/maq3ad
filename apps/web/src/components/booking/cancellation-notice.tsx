"use client";

import { DateTime } from "@/components/ui/date-time";
import { ClockIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { zoneName } from "@/i18n/zones";
import { useLocale, useMessages } from "@/lib/messages";
import { plural } from "@/lib/text";

export type CancellationNoticeProps = {
  kind: "tickets" | "pitch";
  /** What a cancellation gives back: the whole total, fee included. */
  totalMinor: number;
  currency?: string;
  /** `cancelDeadlineAt` from the API. */
  deadline: string;
  timeZone: string;
  /** `cancellableAfterPayment` from the API; false shows the warning instead. */
  cancellable: boolean;
  /** For pitches: the policy's hours before the slot, shown next to the date. */
  hoursBefore?: number;
};

/** Until when, exactly, this booking can be cancelled. Place it right above the pay button. */
export function CancellationNotice({
  kind,
  totalMinor,
  currency = "EGP",
  deadline,
  timeZone,
  cancellable,
  hoursBefore = 6,
}: CancellationNoticeProps) {
  const t = useMessages("common").cancellation;
  const locale = useLocale();

  if (!cancellable) {
    return (
      <Notice tone="warn" title={t.closedTitle}>
        {t.closed}
      </Notice>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-card border border-line-soft bg-surface px-4 py-3.5 text-sm">
      <ClockIcon className="mt-0.5 text-accent-text" />
      <div className="grid gap-1">
        <p className="font-bold">{t.title}</p>
        <p className="text-muted">
          <RichText
            text={t[kind]}
            values={{
              total: <Price minor={totalMinor} currency={currency} locale={locale} className="font-bold text-text" />,
              deadline: (
                <DateTime
                  iso={deadline}
                  timeZone={timeZone}
                  locale={locale}
                  format="dateTimeLong"
                  className="font-bold text-text"
                />
              ),
              zone: zoneName(timeZone, locale),
              before: plural(locale, hoursBefore, t.before),
            }}
          />
        </p>
      </div>
    </div>
  );
}
