import { scheduleApi, type ScheduleItem } from "../api";
import { calledOff } from "../domain/agenda";

/** What the bookings themselves said. A cancelled booking never changes its mind. */
const confirmed = new Map<string, boolean>();

/**
 * The schedule says "cancelled" for a confirmed booking and for a hold that its owner gave up
 * alike. The second was never a booking: here it gets the state of a hold whose time ran out,
 * so that it reads "not completed" and shows no amount. Only the booking itself tells the two
 * apart, so it is asked for, once; without an answer the item stays as the server sent it.
 */
export async function settleCancelled(
  items: readonly ScheduleItem[],
  confirmedAt: typeof scheduleApi.confirmedAt = scheduleApi.confirmedAt,
): Promise<ScheduleItem[]> {
  return Promise.all(
    items.map(async (item) => {
      if (item.status !== "cancelled" || calledOff(item)) return item;
      if (!confirmed.has(item.id)) {
        try {
          confirmed.set(item.id, (await confirmedAt(item)) !== null);
        } catch {
          return item;
        }
      }
      return confirmed.get(item.id) ? item : { ...item, status: "expired" as const };
    }),
  );
}
