import type { PitchBooking, PitchBookingStatus } from "../api/types";

/** Where a visit to the checkout page belongs, given the booking's state. */
export type CheckoutStep = "details" | "payment" | "done" | "ended";

export function checkoutStep(status: PitchBookingStatus): CheckoutStep {
  switch (status) {
    case "held":
      return "details";
    case "pendingPayment":
      return "payment";
    case "expired":
    case "cancelled":
      return "ended";
    default:
      return "done";
  }
}

/** The deadline an unpaid booking runs against, or null when there is none. */
export function unpaidDeadline(booking: PitchBooking): string | null {
  if (booking.status === "held") return booking.holdExpiresAt;
  if (booking.status === "pendingPayment") return booking.paymentDueAt;
  return null;
}

/** The unpaid booking of a pitch that can still be finished, if the customer has one. */
export function openBookingOf(bookings: PitchBooking[], pitchId: string, now: number): PitchBooking | null {
  return (
    bookings.find((booking) => {
      const deadline = unpaidDeadline(booking);
      return booking.pitch.id === pitchId && deadline !== null && Date.parse(deadline) > now;
    }) ?? null
  );
}

export function checkoutPath(id: string): string {
  return `/checkout/pitch/${id}`;
}
export function bookingPath(id: string): string {
  return `/bookings/pitches/${id}`;
}
export function pitchPath(slug: string, day?: string): string {
  return `/pitches/${slug}${day ? `?day=${day}` : ""}`;
}
