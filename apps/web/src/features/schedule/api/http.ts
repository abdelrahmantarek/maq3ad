import { visitorApi } from "@/features/auth/lib/session-end";
import type { Locale } from "@/i18n/config";
import type { PitchBooking, TicketOrder } from "./booking-types";
import type { ItemRef, ScheduleApi, ScheduleQuery } from "./types";

export function scheduleQueryString(query: ScheduleQuery): string {
  const params = new URLSearchParams();
  for (const key of ["from", "to", "scope", "page", "pageSize"] as const) {
    const value = query[key];
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** A link carries the browser's languages, not the site's, so the language is named. */
const fileHref = (locale: Locale, ref?: ItemRef) =>
  `/api/app/v1/me/schedule${ref ? `/${ref.kind}/${encodeURIComponent(ref.id)}` : ""}.ics?lang=${locale}`;

export const httpSchedule: ScheduleApi = {
  list: (query, signal) => visitorApi(`/me/schedule${scheduleQueryString(query)}`, { signal, cache: "no-store" }),
  next: (signal) => visitorApi("/me/schedule/next", { signal, cache: "no-store" }),
  pending: (signal) => visitorApi("/me/schedule/pending", { signal, cache: "no-store" }),
  confirmedAt: async ({ kind, id }) => {
    const path = `/${kind === "match" ? "ticket-orders" : "pitch-bookings"}/${encodeURIComponent(id)}`;
    return (await visitorApi<TicketOrder | PitchBooking>(path, { cache: "no-store" })).confirmedAt;
  },
  fileHref,
  file: async (locale, ref) => {
    const response = await fetch(fileHref(locale, ref), { credentials: "same-origin" });
    if (!response.ok) throw new Error(`calendar file: ${response.status}`);
    return response.blob();
  },
  feed: (signal) => visitorApi("/me/calendar-feed", { signal, cache: "no-store" }),
  createFeed: () => visitorApi("/me/calendar-feed", { method: "POST" }),
  deleteFeed: () => visitorApi("/me/calendar-feed", { method: "DELETE" }),
};
