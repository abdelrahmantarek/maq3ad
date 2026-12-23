import type { ItemRef } from "../api/types";
import { isDate } from "./dates";

export const calendarViews = ["month", "week", "list"] as const;
export type CalendarView = (typeof calendarViews)[number];

/** `null` means "not chosen": the page then picks what suits the screen. */
export type CalendarState = { view: CalendarView | null; date: string | null; item: ItemRef | null };

/** Reads the address of the calendar page; values that make no sense are ignored. */
export function parseCalendarState(params: { get(name: string): string | null }): CalendarState {
  const view = params.get("view");
  const date = params.get("date");
  const [kind, id] = (params.get("item") ?? "").split(":");
  return {
    view: calendarViews.find((name) => name === view) ?? null,
    date: isDate(date) ? date : null,
    item: (kind === "match" || kind === "pitch") && id && /^[A-Za-z0-9-]{1,64}$/.test(id) ? { kind, id } : null,
  };
}

export function calendarQuery(state: CalendarState): string {
  const params = new URLSearchParams();
  if (state.view) params.set("view", state.view);
  if (state.date) params.set("date", state.date);
  const text = params.toString();
  // Written by hand to keep the colon readable in the address bar.
  const item = state.item ? `item=${state.item.kind}:${state.item.id}` : "";
  const query = [text, item].filter(Boolean).join("&");
  return query ? `?${query}` : "";
}
