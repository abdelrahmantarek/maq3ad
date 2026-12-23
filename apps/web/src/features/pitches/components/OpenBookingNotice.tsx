"use client";

import { HoldTimer } from "@/components/booking/hold-timer";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { pitchesApi, type PitchBooking } from "../api";
import { checkoutPath, unpaidDeadline } from "../domain/booking";
import { useIntent, withSession } from "../hooks/use-intent";
import { useLabels } from "../hooks/use-labels";
import { useProblemText } from "../hooks/use-problem-text";

/** Shown over the hours when the visitor came back without finishing a booking here. */
export function OpenBookingNotice({ booking, onReleased }: { booking: PitchBooking; onReleased: () => void }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const labels = useLabels(booking.timeZone);
  const problemText = useProblemText();
  const { busy, run } = useIntent();
  const deadline = unpaidDeadline(booking);

  async function release() {
    try {
      const done = await run("release", booking.id, (requestId) =>
        withSession(() => pitchesApi.cancelBooking(booking.id, { requestId })),
      );
      if (!done) return;
      toast({ message: t.open.released, tone: "success" });
      onReleased();
    } catch (error) {
      toast({ message: problemText(error), tone: "danger" });
      onReleased();
    }
  }

  return (
    <Card as="section" className="grid gap-3 border-accent-line">
      <div className="grid gap-1">
        <h3 className="text-base">{t.open.title}</h3>
        <p className="text-sm text-muted">
          {formatDay(labels.dayOf(booking.startsAt), locale, "dateLong")}
          <span className="block">{labels.range(booking.startsAt, booking.endsAt)}</span>
        </p>
      </div>
      {deadline ? (
        <HoldTimer
          compact
          kind={booking.status === "held" ? "hold" : "payment"}
          expiresAt={deadline}
          onExpire={onReleased}
        />
      ) : null}
      <div className="flex flex-wrap gap-2.5">
        <LinkButton href={localePath(locale, checkoutPath(booking.id))}>{t.open.continue}</LinkButton>
        <Button variant="ghost" busy={busy !== null} onClick={release}>
          {busy ? t.open.releasing : t.open.release}
        </Button>
      </div>
    </Card>
  );
}
