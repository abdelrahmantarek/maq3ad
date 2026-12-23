"use client";

import { useEffect, useRef } from "react";
import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { DemoPayPanel, type PayOutcome } from "@/components/booking/demo-pay-panel";
import { isApiError } from "@/lib/api";
import { pitchesApi, type PitchBooking } from "../api";
import { withSession } from "../hooks/use-intent";

/** The last step: until when it can be cancelled, then the demo payment. */
export function CheckoutPayment({
  booking,
  takeFocus,
  onPaid,
  onStale,
}: {
  booking: PitchBooking;
  takeFocus: boolean;
  /** Resolves once the visitor is on the way to the paid booking. */
  onPaid: () => Promise<void>;
  onStale: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (takeFocus) box.current?.focus();
  }, [takeFocus]);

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
    <div ref={box} tabIndex={-1} className="grid content-start gap-6 outline-none">
      <CancellationNotice
        kind="pitch"
        totalMinor={booking.pricing.totalMinor}
        currency={booking.pricing.currency}
        deadline={booking.cancelDeadlineAt}
        timeZone={booking.timeZone}
        cancellable={booking.cancellableAfterPayment}
      />
      <DemoPayPanel totalMinor={booking.pricing.totalMinor} currency={booking.pricing.currency} onPay={pay} />
    </div>
  );
}
