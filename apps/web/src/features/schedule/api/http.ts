import { api } from "@/lib/api";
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

const fileHref = (ref?: ItemRef) =>
  ref ? `/api/app/v1/me/schedule/${ref.kind}/${encodeURIComponent(ref.id)}.ics` : "/api/app/v1/me/schedule.ics";

export const httpSchedule: ScheduleApi = {
  list: (query, signal) => api(`/me/schedule${scheduleQueryString(query)}`, { signal, cache: "no-store" }),
  next: (signal) => api("/me/schedule/next", { signal, cache: "no-store" }),
  pending: (signal) => api("/me/schedule/pending", { signal, cache: "no-store" }),
  fileHref,
  file: async (ref) => {
    const response = await fetch(fileHref(ref), { credentials: "same-origin" });
    if (!response.ok) throw new Error(`calendar file: ${response.status}`);
    return response.blob();
  },
  feed: (signal) => api("/me/calendar-feed", { signal, cache: "no-store" }),
  createFeed: () => api("/me/calendar-feed", { method: "POST" }),
  deleteFeed: () => api("/me/calendar-feed", { method: "DELETE" }),
};
