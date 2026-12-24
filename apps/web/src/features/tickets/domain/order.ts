import type { TicketOrder } from "../api/types";

/**
 * An order that ended before it became a booking: its time ran out, or its owner gave it up. One
 * that staff ended, alone or with its match, is a cancellation like any other: its owner is told so.
 */
export function neverConfirmed(order: Pick<TicketOrder, "status" | "confirmedAt" | "changeNotice">): boolean {
  const { status, confirmedAt, changeNotice } = order;
  const calledOff = changeNotice?.kind === "cancelledByStaff" || changeNotice?.kind === "matchCancelled";
  return status === "expired" || (status === "cancelled" && confirmedAt === null && !calledOff);
}
