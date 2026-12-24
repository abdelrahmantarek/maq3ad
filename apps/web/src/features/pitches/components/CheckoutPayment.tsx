"use client";

import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { ConfirmPanel, type PayOutcome } from "@/components/booking/confirm-panel";
import { isApiError } from "@/lib/api";
import { cx } from "@/lib/cx";
import { pitchesApi, type PitchBooking } from "../api";
import { withSession } from "../hooks/use-intent";
import { useStepStart } from "../hooks/use-step-start";

/** The last step: until when it can be cancelled, then the button that confirms. */
export function CheckoutPayment({
  booking,
  replaced,
  onPaid,
  onStale,
}: {
  booking: PitchBooking;
  /** It took the place of the details, under the hands of the visitor. */
  replaced: boolean;
  /** Resolves once the visitor is on the way to the paid booking. */
  onPaid: () => Promise<void>;
  onStale: () => void;
}) {
  const start = useStepStart(replaced);

  async function pay(outcome: PayOutcome, requestId: string): Promise<"paid" | "declined"> {
    const { payment } = booking;
    if (!payment) throw new Error("A booking that waits for payment has a payment.");
    try {
      const result = await withSession(() => pitchesApi.payDemo(payment.id, { outcome, requestId }));
      if (result.declined) return "declined";
    } catch (error) {
      if (isApiError(error) && error.status === 409) onStale();
      throw error;
    }
    await onPaid();
    return "paid";
  }

  return (
    // On wide screens the steps and the time left are just above, and stay on screen.
    <div ref={start} className={cx("grid content-start gap-6 md:scroll-mt-32 [&_h2]:outline-none", replaced && "arrive")}>
      <CancellationNotice
        kind="pitch"
        totalMinor={booking.pricing.totalMinor}
        currency={booking.pricing.currency}
        deadline={booking.cancelDeadlineAt}
        timeZone={booking.timeZone}
        cancellable={booking.cancellableAfterPayment}
      />
      <ConfirmPanel totalMinor={booking.pricing.totalMinor} currency={booking.pricing.currency} onPay={pay} />
    </div>
  );
}
