"use client";

import { useState } from "react";
import { useWhileOpen } from "@/components/motion/use-motion";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { toast } from "@/components/ui/toast";
import { useLocale, useMessages } from "@/lib/messages";
import { pitchesApi, type PitchBooking } from "../api";
import type { BookingState } from "../hooks/use-booking";
import { useIntent, withSession } from "../hooks/use-intent";
import { useProblemText } from "../hooks/use-problem-text";
import { BookingTime } from "./BookingFacts";

/** One confirmation that names the amount given back, and nothing that tries to keep you. */
export function CancelDialog({
  open,
  booking: latest,
  state,
  onClose,
  onDone,
}: {
  open: boolean;
  booking: PitchBooking;
  state: BookingState;
  onClose: () => void;
  onDone: () => void;
}) {
  const booking = useWhileOpen(open, latest);
  const locale = useLocale();
  const t = useMessages("pitches").booking;
  const problemText = useProblemText();
  const { busy, run } = useIntent();
  const [problem, setProblem] = useState<string | null>(null);

  function close() {
    setProblem(null);
    onClose();
  }

  async function confirm() {
    setProblem(null);
    try {
      const next = await run("cancel", booking.id, (requestId) =>
        withSession(() => pitchesApi.cancelBooking(booking.id, { requestId })),
      );
      if (!next) return;
      close();
      state.show(next);
      onDone();
      toast({ message: next.refundedMinor ? t.cancelDone : t.cancelledFree, tone: "success" });
    } catch (error) {
      const text = problemText(error);
      setProblem(text);
      const fresh = await state.reload();
      if (!fresh || fresh.canCancel) return;
      // Nothing left to confirm, so the dialog goes; the reason must not go with it.
      close();
      toast({ message: text, tone: "danger" });
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={busy === null}
      size="sm"
      title={t.cancelTitle}
      description={t.cancelText}
      footer={
        <>
          <Button variant="danger" busy={busy !== null} onClick={confirm}>
            {busy ? t.cancelling : t.cancelConfirm}
          </Button>
          <Button variant="ghost" disabled={busy !== null} onClick={close}>
            {t.cancelKeep}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {/* First, so that it is in sight on the smallest phone with large text. */}
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-dashed border-line pb-3">
          {booking.refundableMinor > 0 ? (
            <>
              <span>{t.cancelRefund}</span>
              <Price
                minor={booking.refundableMinor}
                currency={booking.pricing.currency}
                locale={locale}
                className="text-xl font-bold"
              />
            </>
          ) : (
            <span className="text-muted">{t.cancelledFree}</span>
          )}
        </p>
        <p>
          <span className="block">{booking.pitch.name[locale]}</span>
          <BookingTime booking={booking} />
        </p>
        {problem ? (
          <Notice tone="danger" live>
            {problem}
          </Notice>
        ) : null}
      </div>
    </Dialog>
  );
}
