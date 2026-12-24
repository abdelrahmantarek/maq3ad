import type { AvailabilityDay, PitchBooking, PitchBookingStatus, PitchDetail, Slot } from "../api/types";
import { longestRun, selectedSlots, selectionTotal } from "./selection";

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

/**
 * A hold that ended before it became a booking: its time ran out, or it was given up. One that
 * staff ended is a cancellation like any other, with a notice that says so.
 */
export function neverConfirmed(booking: Pick<PitchBooking, "status" | "confirmedAt" | "changeNotice">): boolean {
  return booking.confirmedAt === null && booking.changeNotice === null && checkoutStep(booking.status) === "ended";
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

/** Until when a booking that starts then could be cancelled, by the pitch's policy. */
export function cancelDeadline(startsAt: string, policy: Pick<PitchDetail["policy"], "cancelUntilHoursBefore">): string {
  return new Date(Date.parse(startsAt) - policy.cancelUntilHoursBefore * 3_600_000).toISOString();
}

type Movable = Pick<PitchBooking, "startsAt" | "slots" | "lines" | "pricing">;

/**
 * The hours of a day a booking can move to: the same length at the same total. The booking's
 * own hours count as free, so it can also move by a single hour.
 */
export function moveOptions(day: Pick<AvailabilityDay, "slots">, booking: Movable): Pick<Slot, "startsAt" | "endsAt">[] {
  const own = new Set(booking.lines.map((line) => line.startsAt));
  const slots = day.slots.map((slot) =>
    slot.status === "mine" && own.has(slot.startsAt) ? { ...slot, status: "free" as const } : slot,
  );
  return slots.flatMap(({ startsAt }) => {
    if (startsAt === booking.startsAt || longestRun(slots, startsAt, booking.slots) < booking.slots) return [];
    const wanted = selectedSlots(slots, { startsAt, count: booking.slots });
    const last = wanted.at(-1);
    return last && selectionTotal(wanted) === booking.pricing.totalMinor ? [{ startsAt, endsAt: last.endsAt }] : [];
  });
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
