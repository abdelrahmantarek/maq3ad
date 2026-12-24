"use client";

import { useState } from "react";
import { usePresence, useTurn } from "@/components/motion/use-motion";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Notice } from "@/components/ui/notice";
import { LoadingRegion } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { isApiError } from "@/lib/api";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import { pitchesApi, type PitchBooking } from "../api";
import { moveOptions } from "../domain/booking";
import { chooseDay } from "../domain/days";
import { useAvailability } from "../hooks/use-availability";
import type { BookingState } from "../hooks/use-booking";
import { useIntent, withSession } from "../hooks/use-intent";
import { useLabels } from "../hooks/use-labels";
import { useProblemText } from "../hooks/use-problem-text";
import { BookingTime } from "./BookingFacts";
import { DayStrip, DayStripSkeleton } from "./DayStrip";
import { HoursSkeleton } from "./HoursGrid";

/** Answers about the booking itself; the others are about the hours on screen. */
const aboutTheBooking = ["version_conflict", "cancel_window_closed", "booking_not_cancellable"];

type Props = { open: boolean; booking: PitchBooking; state: BookingState; onClose: () => void; onDone: () => void };

/** Moves a paid booking to another time of the same length and price. */
export function MoveDialog(props: Props) {
  // The hours are only fetched, and kept fresh, while the dialog is on screen.
  return usePresence(props.open) ? <PresentMoveDialog {...props} /> : null;
}

function PresentMoveDialog({ open, booking, state, onClose, onDone }: Props) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const labels = useLabels(booking.timeZone);
  const problemText = useProblemText();
  const { busy, run } = useIntent();
  const { data, error: loadError, reload } = useAvailability({
    pitchId: booking.pitch.id,
    timeZone: booking.timeZone,
    bookAheadDays: 14,
  });
  const [wantedDay, setWantedDay] = useState(labels.dayOf(booking.startsAt));
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const day = data ? chooseDay(data.days, wantedDay) : null;
  const options = day ? moveOptions(day, booking) : [];
  const chosen = options.find((slot) => slot.startsAt === startsAt) ?? null;
  const page = useTurn<HTMLDivElement>(day?.date ?? null);

  async function confirm() {
    if (!chosen) return;
    setProblem(null);
    const wish = { startsAt: chosen.startsAt, version: booking.version };
    try {
      const next = await run("move", wish, (requestId) =>
        withSession(() => pitchesApi.rescheduleBooking(booking.id, { ...wish, requestId })),
      );
      if (!next) return;
      onClose();
      state.show(next);
      onDone();
      toast({ message: t.move.done, tone: "success" });
    } catch (error) {
      const text = problemText(error);
      setProblem(text);
      if (!isApiError(error)) return;
      if (!aboutTheBooking.includes(error.code)) return void reload();
      const fresh = await state.reload();
      if (!fresh || fresh.canReschedule) return;
      // The dialog goes with the right to move; the reason must not go with it.
      onClose();
      toast({ message: text, tone: "danger" });
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={busy === null}
      size="lg"
      title={t.move.title}
      description={fill(t.move.text, { hours: plural(locale, booking.slots, t.hours) })}
      footer={
        <Button busy={busy !== null} disabled={!chosen} onClick={confirm}>
          {busy ? t.move.confirming : t.move.confirm}
        </Button>
      }
    >
      <div className="grid gap-5">
        <p className="text-sm">
          <span className="text-muted">{t.move.current}</span>
          <BookingTime booking={booking} />
        </p>
        {problem ? (
          <Notice tone="danger" live>
            {problem}
          </Notice>
        ) : null}
        {data && day ? (
          <div className="arrive grid gap-5">
            <DayStrip
              days={data.days}
              selected={day.date}
              onSelect={(date) => {
                setWantedDay(date);
                setStartsAt(null);
              }}
            />
            {options.length > 0 ? (
              <div
                ref={page}
                role="radiogroup"
                aria-label={t.move.times}
                className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2"
              >
                {options.map((slot) => {
                  const on = slot.startsAt === chosen?.startsAt;
                  return (
                    <label
                      key={slot.startsAt}
                      className={cx(
                        "grid min-h-12 content-center rounded-control border px-3 py-2 text-center text-sm font-bold text-balance press",
                        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
                        on
                          ? "action pick border-transparent shadow-pill"
                          : "border-line bg-surface shadow-pill hover:border-line-strong hover:bg-accent-soft",
                      )}
                    >
                      <input
                        type="radio"
                        name="startsAt"
                        value={slot.startsAt}
                        checked={on}
                        onChange={() => setStartsAt(slot.startsAt)}
                        className="sr-only"
                      />
                      {labels.range(slot.startsAt, slot.endsAt)}
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted">{t.move.none}</p>
            )}
          </div>
        ) : loadError ? (
          <ErrorState error={loadError} title={t.schedule.errorTitle} onRetry={reload} />
        ) : (
          <LoadingRegion label={t.schedule.loading} className="grid gap-5">
            <DayStripSkeleton />
            <HoursSkeleton slots={8} />
          </LoadingRegion>
        )}
      </div>
    </Dialog>
  );
}
