import type { Slot } from "../api/types";

/** A run of consecutive slots of one day: the start of the first one and how many. */
export type Selection = { startsAt: string; count: number };

const follows = (a: Slot | undefined, b: Slot | undefined) => a !== undefined && b !== undefined && a.endsAt === b.startsAt;

/** How many consecutive free slots start at `startsAt`, up to `max`. */
export function longestRun(slots: Slot[], startsAt: string, max: number): number {
  let index = slots.findIndex((slot) => slot.startsAt === startsAt);
  if (index < 0 || slots[index]?.status !== "free") return 0;
  let count = 1;
  while (count < max && follows(slots[index], slots[index + 1]) && slots[index + 1]?.status === "free") {
    index += 1;
    count += 1;
  }
  return count;
}

export function selectedSlots(slots: Slot[], selection: Selection | null): Slot[] {
  if (!selection) return [];
  const first = slots.findIndex((slot) => slot.startsAt === selection.startsAt);
  return first < 0 ? [] : slots.slice(first, first + selection.count);
}

/**
 * Whether the selection can still be booked. Availability changes while the page is open, so
 * a selection is checked again after every refresh.
 */
export function isBookable(slots: Slot[], selection: Selection, max: number): boolean {
  return longestRun(slots, selection.startsAt, max) >= selection.count;
}

export type TapResult = { selection: Selection | null; limitReached: boolean };

/**
 * A tap on a slot. Next to the selection it grows it, on one of its ends it shrinks it, on the
 * only chosen slot it clears it, and anywhere else it starts again from that slot.
 */
export function tapSlot(slots: Slot[], selection: Selection | null, tapped: string, max: number): TapResult {
  const at = slots.findIndex((slot) => slot.startsAt === tapped);
  if (slots[at]?.status !== "free") return { selection, limitReached: false };
  const restart: TapResult = { selection: { startsAt: tapped, count: 1 }, limitReached: false };

  const first = selection ? slots.findIndex((slot) => slot.startsAt === selection.startsAt) : -1;
  if (!selection || first < 0) return restart;
  const last = first + selection.count - 1;

  if (at >= first && at <= last) {
    if (selection.count === 1) return { selection: null, limitReached: false };
    if (at === last) return { selection: { ...selection, count: selection.count - 1 }, limitReached: false };
    const next = slots[first + 1];
    if (at === first && next) {
      return { selection: { startsAt: next.startsAt, count: selection.count - 1 }, limitReached: false };
    }
    return restart;
  }

  const after = at === last + 1 && follows(slots[last], slots[at]);
  const before = at === first - 1 && follows(slots[at], slots[first]);
  if (!after && !before) return restart;
  if (selection.count >= max) return { selection, limitReached: true };
  return {
    selection: { startsAt: before ? tapped : selection.startsAt, count: selection.count + 1 },
    limitReached: false,
  };
}

export type Period = { startsAt: string; endsAt: string; count: number };

/** Joins slots that touch into periods: 17–18, 18–19 and 20–21 become 17–19 and 20–21. */
export function mergeSlots(slots: Pick<Slot, "startsAt" | "endsAt">[]): Period[] {
  const periods: Period[] = [];
  for (const slot of [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const last = periods.at(-1);
    if (last?.endsAt === slot.startsAt) {
      last.endsAt = slot.endsAt;
      last.count += 1;
    } else {
      periods.push({ startsAt: slot.startsAt, endsAt: slot.endsAt, count: 1 });
    }
  }
  return periods;
}

/**
 * What the chosen slots come to, for the live summary before anything is held. It only adds up
 * the server's own fee-included totals; the amount that counts is the one on the booking the
 * server returns, and every later screen shows that one.
 */
export function selectionTotal(slots: Pick<Slot, "totalMinor">[]): number {
  return slots.reduce((sum, slot) => sum + slot.totalMinor, 0);
}
