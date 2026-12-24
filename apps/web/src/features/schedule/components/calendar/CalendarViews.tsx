"use client";

import { Segmented } from "@/components/ui/segmented";
import { useMessages } from "@/lib/messages";
import { useCalendarView } from "./use-calendar";

/** Month, week or list: beside the page's title, so that the calendar itself starts higher. */
export function CalendarViews() {
  const t = useMessages("schedule").calendar.views;
  const { view, show } = useCalendarView();
  return (
    <Segmented
      label={t.label}
      value={view}
      onChange={show}
      options={[
        { value: "month", label: t.month },
        { value: "week", label: t.week },
        { value: "list", label: t.list },
      ]}
    />
  );
}
