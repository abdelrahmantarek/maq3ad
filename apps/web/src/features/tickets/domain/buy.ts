import { isApiError } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import type { Acceptance, Contact, SeatLine, TicketHold, TicketOrder, TicketsApi } from "../api/types";
import { forgetRequest, requestIdFor } from "./intent";

/** What is on screen when the pay button is pressed. */
export type Deal =
  | { kind: "hold"; hold: TicketHold; contact: Contact; acceptance: Acceptance }
  /** The order exists already and waits for its payment. */
  | { kind: "order"; order: TicketOrder };

/** One press of the button. `requestId` stays the same when the same press is repeated. */
export type Press = { outcome: "succeed" | "decline"; requestId: string };

export type Bought =
  | { kind: "paid" | "declined"; order: TicketOrder }
  /** The basket is not the one on screen any more. Nothing was paid: show the new one and ask again. */
  | { kind: "changed" };

const numbersOf = (lines: SeatLine[]) => lines.map((line) => line.seat).sort((a, b) => a - b);

/** Whether an order is for the very seats and the very amount that were on screen. */
function isFor(order: TicketOrder, seats: number[], totalMinor: number): boolean {
  const ordered = numbersOf(order.seats);
  return (
    order.pricing.totalMinor === totalMinor &&
    order.payment?.amountMinor === totalMinor &&
    ordered.length === seats.length &&
    ordered.every((seat, i) => seat === seats[i])
  );
}

/** Seats that are gone before their time were given back or ordered in another tab. */
const changedElsewhere = (error: unknown, hold: TicketHold) =>
  isApiError(error) &&
  (error.code === "hold_changed" || (error.code === "hold_not_found" && Date.parse(hold.expiresAt) > serverNow()));

/**
 * Makes the order unless there is one, then pays for it. What the visitor agreed to by
 * pressing are the seats and the total on screen: the server is told both and refuses when
 * the basket was changed elsewhere, and no order is paid for that is not exactly for them.
 * `onOrder` hears of the order before it is paid for: from then on it is what the page shows.
 */
export async function buy(
  api: Pick<TicketsApi, "createOrder" | "payDemo">,
  deal: Deal,
  { outcome, requestId }: Press,
  onOrder: (order: TicketOrder) => void,
): Promise<Bought> {
  const shown = deal.kind === "hold" ? deal.hold : deal.order;
  const seats = numbersOf(shown.seats);
  const { totalMinor } = shown.pricing;

  let order: TicketOrder;
  if (deal.kind === "order") {
    order = deal.order;
  } else {
    const { hold, contact, acceptance } = deal;
    const { matchId } = hold;
    try {
      order = await api.createOrder({
        matchId,
        requestId: await requestIdFor([matchId, hold.expiresAt, seats, totalMinor, contact]),
        seats,
        totalMinor,
        contact,
        acceptance,
      });
    } catch (error) {
      if (changedElsewhere(error, hold)) return { kind: "changed" };
      throw error;
    }
    forgetRequest();
  }
  if (!isFor(order, seats, totalMinor)) return { kind: "changed" };
  onOrder(order);
  if (!order.payment) throw new Error("An order without a payment cannot be paid for");
  const { declined } = await api.payDemo(order.payment.id, { outcome, requestId });
  return { kind: declined ? "declined" : "paid", order };
}
