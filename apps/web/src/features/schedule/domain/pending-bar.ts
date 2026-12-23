import type { ScheduleItem } from "../api/types";

/**
 * Whether the open page already counts down for one of these bookings, so that a reminder on
 * top of it would be a second clock for the same thing: every checkout, the list of bookings,
 * the page of the booking itself, and the seats of the match whose seats are being kept.
 */
export function hasOwnCountdown(pathname: string, pending: readonly Pick<ScheduleItem, "id" | "path">[]): boolean {
  const page = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "").replace(/\/$/, "");
  if (page === "/bookings" || page.startsWith("/checkout/")) return true;
  return pending.some((item) => page === item.path || page.split("/").includes(item.id));
}
