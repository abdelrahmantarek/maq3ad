import type { AvailabilityDay, Slot } from "../api/types";
import { addDays, isDateKey, localParts } from "./zoned-time";

const SATURDAY = 6;

/** True for a day that opens a new week in the strip (weeks start on Saturday). */
export function startsWeek(day: Pick<AvailabilityDay, "weekday">, index: number): boolean {
  return index > 0 && day.weekday === SATURDAY;
}

export type DayState = "open" | "full" | "closed";

export function dayState(day: AvailabilityDay): DayState {
  if (day.closed || day.slots.length === 0) return "closed";
  return day.slots.some((slot) => slot.status === "free") ? "open" : "full";
}

/** The day to show: the one asked for when it is offered, else the first with a free hour. */
export function chooseDay(days: AvailabilityDay[], wanted: string | null): AvailabilityDay | null {
  const asked = wanted && isDateKey(wanted) ? days.find((day) => day.date === wanted) : undefined;
  return asked ?? days.find((day) => dayState(day) === "open") ?? days[0] ?? null;
}

/** The next day after `date` that still has a free hour. */
export function nextOpenDay(days: AvailabilityDay[], date: string): AvailabilityDay | null {
  return days.find((day) => day.date > date && dayState(day) === "open") ?? null;
}

export type PartOfDay = "morning" | "afternoon" | "evening" | "afterMidnight";
export type SlotGroup = { part: PartOfDay; slots: Slot[] };

/**
 * Splits a day's hours into parts that are easy to scan. Hours after midnight still belong to
 * the evening they continue, so they come last and are labelled as the next day.
 */
export function groupSlots(day: AvailabilityDay, timeZone: string): SlotGroup[] {
  const groups: SlotGroup[] = [];
  for (const slot of day.slots) {
    const local = localParts(slot.startsAt, timeZone);
    const hour = Number(local.time.slice(0, 2));
    const part: PartOfDay =
      local.date > day.date ? "afterMidnight" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
    const last = groups.at(-1);
    if (last?.part === part) last.slots.push(slot);
    else groups.push({ part, slots: [slot] });
  }
  return groups;
}

export function relativeDay(date: string, today: string): "today" | "tomorrow" | null {
  if (date === today) return "today";
  return date === addDays(today, 1) ? "tomorrow" : null;
}
