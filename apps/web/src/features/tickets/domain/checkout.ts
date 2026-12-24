import { isApiError } from "@/lib/api";
import type { TicketHold, TicketOrder, TicketsApi } from "../api/types";

/** Where a visitor stands between choosing seats and having tickets. */
export type Checkout =
  | { kind: "hold"; hold: TicketHold }
  /** The order exists and waits for its payment. */
  | { kind: "order"; order: TicketOrder }
  /** Nothing is left to do here: the booking's own page tells how it ended. */
  | { kind: "settled"; order: TicketOrder }
  | { kind: "none" };

/** A booking paid this recently is what somebody who reloads the checkout is looking for. */
const justPaid = 10 * 60_000;

const placed = (order: TicketOrder): Checkout =>
  order.status === "pendingPayment" ? { kind: "order", order } : { kind: "settled", order };

/**
 * Asks the server rather than remembering: a reload, the back button or an answer that got
 * lost on the way all end up at the same place.
 */
export async function findCheckout(
  api: Pick<TicketsApi, "getHold" | "getOrder" | "listOrders">,
  matchId: string,
  orderId: string | null,
  hasVisitor: () => Promise<boolean>,
): Promise<Checkout> {
  if (orderId) return placed(await api.getOrder(orderId));
  // Nobody is signed in and there is no guest either, so nothing can be kept. Asking anyway
  // would only leave a refused request in the console.
  if (!(await hasVisitor())) return { kind: "none" };
  try {
    const hold = await api.getHold(matchId);
    if (hold) return { kind: "hold", hold };
    const { items } = await api.listOrders();
    const [last] = items
      .filter((order) => order.match.id === matchId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    if (last?.status === "pendingPayment") return placed(last);
    const paidAt = last?.status === "confirmed" ? Date.parse(last.confirmedAt ?? "") : Number.NaN;
    if (last && Date.parse(last.serverTime) - paidAt < justPaid) return placed(last);
    return { kind: "none" };
  } catch (error) {
    // The session ended meanwhile, and its seats with it.
    if (isApiError(error) && error.status === 401) return { kind: "none" };
    throw error;
  }
}
