"use client";

import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { toast } from "@/components/ui/toast";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { pitchesApi, type PitchBooking } from "../api";
import type { BookingState } from "../hooks/use-booking";
import { useIntent, withSession } from "../hooks/use-intent";
import { useProblemText } from "../hooks/use-problem-text";

/** What the venue changed and why, with the two answers while one is still expected. */
export function ChangeNoticeCard({
  booking,
  state,
  onDecline,
}: {
  booking: PitchBooking;
  state: BookingState;
  onDecline: () => void;
}) {
  const locale = useLocale();
  const t = useMessages("pitches").change;
  const problemText = useProblemText();
  const { busy, run } = useIntent();
  const notice = booking.changeNotice;
  if (!notice) return null;

  const moved = notice.kind === "moved" || notice.kind === "matchRescheduled";
  const at = (iso: string) => (
    <DateTime iso={iso} timeZone={booking.timeZone} locale={locale} format="dateTimeLong" className="font-bold text-text" />
  );

  async function accept() {
    try {
      const next = await run("accept", booking.id, (requestId) =>
        withSession(() => pitchesApi.acceptChange(booking.id, { requestId })),
      );
      if (!next) return;
      state.show(next);
      toast({ message: t.accepted, tone: "success" });
    } catch (error) {
      toast({ message: problemText(error), tone: "danger" });
      void state.reload();
    }
  }

  return (
    <Notice
      tone={notice.needsAnswer ? "warn" : "info"}
      title={moved ? t.movedTitle : t.cancelledTitle}
      action={
        notice.needsAnswer ? (
          <>
            <Button busy={busy !== null} onClick={accept}>
              {busy ? t.accepting : t.accept}
            </Button>
            <Button variant="secondary" disabled={busy !== null} onClick={onDecline}>
              {t.decline}
            </Button>
          </>
        ) : null
      }
    >
      <div className="grid gap-1">
        {moved && notice.previousStartsAt ? (
          <p>
            <RichText text={t.movedText} values={{ before: at(notice.previousStartsAt), after: at(booking.startsAt) }} />
          </p>
        ) : null}
        {notice.reason ? <p>{fill(t.reason, { reason: notice.reason })}</p> : null}
        {notice.needsAnswer ? (
          <p>
            <RichText
              text={t.choice}
              values={{
                total: (
                  <Price
                    minor={booking.refundableMinor}
                    currency={booking.pricing.currency}
                    locale={locale}
                    className="font-bold text-text"
                  />
                ),
              }}
            />
          </p>
        ) : null}
      </div>
    </Notice>
  );
}
