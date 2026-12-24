"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { MouseEvent } from "react";
import type { ScheduleItem } from "../../api";
import { dayOf } from "../../domain/agenda";
import { calendarQuery, parseCalendarState, type CalendarState, type CalendarView } from "../../domain/calendar-state";

/** Marks history entries made by opening an item here, so closing it can step back. */
const openedHere = { mqCalendarItem: true };

/**
 * The calendar's state is its address: day, view and open item survive a reload and can be
 * shared. Moving around replaces the entry (Back leaves the calendar at once); opening an
 * item adds one, so Back closes it.
 */
function useCalendarAddress() {
  const pathname = usePathname();
  const state = parseCalendarState(useSearchParams());
  const hrefFor = (change: Partial<CalendarState>) =>
    `${pathname}${calendarQuery({ view: state.view, date: state.date, item: null, ...change })}`;
  const replace = (change: Partial<CalendarState>) => window.history.replaceState(null, "", hrefFor(change));
  return { pathname, state, hrefFor, replace };
}

/** Month, week or list, for the switch in the page's header. */
export function useCalendarView(): { view: CalendarView; show: (view: CalendarView) => void } {
  const { state, replace } = useCalendarAddress();
  return { view: state.view ?? "month", show: (view) => replace({ view }) };
}

export type Calendar = {
  view: CalendarView;
  date: string;
  item: CalendarState["item"];
  today: string;
  goTo: (date: string) => void;
  hrefOf: (item: ScheduleItem) => string;
  open: (event: MouseEvent, item: ScheduleItem) => void;
  close: () => void;
};

export function useCalendar(today: string): Calendar {
  const { pathname, state, hrefFor, replace } = useCalendarAddress();
  const hrefOf = (item: ScheduleItem) =>
    hrefFor({ date: dayOf(item), item: { kind: item.kind, id: item.id } });

  return {
    view: state.view ?? "month",
    date: state.date ?? today,
    item: state.item,
    today,
    goTo: (target) => replace({ date: target }),
    hrefOf,
    open(event, item) {
      // Leave "open in a new tab" and friends to the browser.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      window.history.pushState(openedHere, "", hrefOf(item));
    },
    close() {
      // The panel also closes itself when the visitor follows a link out of the calendar.
      if (window.location.pathname !== pathname) return;
      const entry = window.history.state as { mqCalendarItem?: boolean } | null;
      if (entry?.mqCalendarItem) window.history.back();
      else replace({});
    },
  };
}
