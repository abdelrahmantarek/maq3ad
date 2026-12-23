"use client";

import { useState } from "react";
import { HoldTimer } from "@/components/booking/hold-timer";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { PitchBooking } from "../api";
import { checkoutPath, unpaidDeadline } from "../domain/booking";
import { useLabels } from "../hooks/use-labels";
import { ReleaseDialog } from "./ReleaseDialog";

/** Shown over the hours when the visitor came back without finishing a booking here. */
export function OpenBookingNotice({ booking, onReleased }: { booking: PitchBooking; onReleased: () => void }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const labels = useLabels(booking.timeZone);
  const [releasing, setReleasing] = useState(false);
  const deadline = unpaidDeadline(booking);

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
        <Button variant="ghost" onClick={() => setReleasing(true)}>
          {t.open.release}
        </Button>
      </div>
      <ReleaseDialog
        open={releasing}
        booking={booking}
        onClose={() => setReleasing(false)}
        onReleased={() => {
          toast({ message: t.open.released, tone: "success" });
          onReleased();
        }}
        onOutdated={onReleased}
      />
    </Card>
  );
}
