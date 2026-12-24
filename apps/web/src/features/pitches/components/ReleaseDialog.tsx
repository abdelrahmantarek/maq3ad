"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { useMessages } from "@/lib/messages";
import { pitchesApi, type PitchBooking } from "../api";
import { useIntent, withSession } from "../hooks/use-intent";
import { useProblemText } from "../hooks/use-problem-text";

/** Asked before unpaid hours are given back: a slip of the finger would lose them to somebody else. */
export function ReleaseDialog({
  open,
  booking,
  onClose,
  onReleased,
  onOutdated,
}: {
  open: boolean;
  booking: PitchBooking;
  onClose: () => void;
  onReleased: (booking: PitchBooking) => void;
  /** The server refused, so the booking is not what the page shows. */
  onOutdated: () => void;
}) {
  const t = useMessages("pitches");
  const problemText = useProblemText();
  const { busy, run } = useIntent();

  async function release() {
    try {
      const next = await run("release", booking.id, (requestId) =>
        withSession(() => pitchesApi.cancelBooking(booking.id, { requestId })),
      );
      if (!next) return;
      onClose();
      onReleased(next);
    } catch (error) {
      onClose();
      toast({ message: problemText(error), tone: "danger" });
      onOutdated();
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={busy === null}
      size="sm"
      title={t.booking.cancelTitle}
      description={t.open.releaseText}
      footer={
        <>
          <Button variant="danger" busy={busy !== null} onClick={release}>
            {busy ? t.open.releasing : t.booking.cancelConfirm}
          </Button>
          <Button variant="ghost" disabled={busy !== null} onClick={onClose}>
            {t.booking.cancelKeep}
          </Button>
        </>
      }
    />
  );
}
