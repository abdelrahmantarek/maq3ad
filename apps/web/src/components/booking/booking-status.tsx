"use client";

import type { Tone } from "@/components/ui/badge";
import { StatusPill } from "@/components/ui/badge";
import { useMessages } from "@/lib/messages";

/** Every state a ticket order or a pitch booking can be in (docs/api-contract.md). */
export type BookingStatus =
  | "held"
  | "pendingPayment"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "expired"
  | "noShow";

const tones: Record<BookingStatus, Tone> = {
  held: "accent",
  pendingPayment: "warn",
  confirmed: "success",
  completed: "neutral",
  cancelled: "danger",
  expired: "neutral",
  noShow: "neutral",
};

/** The same words and colour for a state wherever a booking appears. */
export function BookingStatusPill({ status, className }: { status: BookingStatus; className?: string }) {
  const t = useMessages("common").bookingStatus;
  return (
    <StatusPill tone={tones[status]} className={className}>
      {t[status]}
    </StatusPill>
  );
}
