"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { DemoPayPanel, type PayOutcome } from "@/components/booking/demo-pay-panel";
import { isApiError } from "@/lib/api";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { pitchesApi, type PitchBooking } from "../api";
import { bookingPath } from "../domain/booking";
import { withSession } from "../hooks/use-intent";

/** The last step: until when it can be cancelled, then the demo payment. */
export function CheckoutPayment({
  booking,
  takeFocus,
  onStale,
}: {
  booking: PitchBooking;
  takeFocus: boolean;
  onStale: () => void;
}) {
  const locale = useLocale();
  const router = useRouter();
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
    router.replace(localePath(locale, bookingPath(booking.id)));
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
