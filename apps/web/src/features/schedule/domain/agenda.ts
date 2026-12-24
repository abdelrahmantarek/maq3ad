import type { ScheduleItem, ScheduleStatus } from "../api/types";
import { localParts } from "./dates";

/** The day an item belongs to on the calendar of the place it happens in. */
export function dayOf(item: Pick<ScheduleItem, "startsAt" | "timeZone">): string {
  return localParts(item.startsAt, item.timeZone).date;
}

/** Ends on a later local day than it starts (a pitch booked from 23:00 to 01:00). */
export function endsNextDay(item: Pick<ScheduleItem, "startsAt" | "endsAt" | "timeZone">): boolean {
  const end = localParts(item.endsAt, item.timeZone);
  // Ending exactly at midnight still reads as the same evening.
  return end.date !== dayOf(item) && end.time !== "00:00";
}

export function byStart(a: ScheduleItem, b: ScheduleItem): number {
  return Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.code.localeCompare(b.code);
}

export type DayGroup = { date: string; items: ScheduleItem[] };

/** Days in order, each with its items in order; days without items do not appear. */
export function groupByDay(items: readonly ScheduleItem[]): DayGroup[] {
  const days = new Map<string, ScheduleItem[]>();
  for (const item of [...items].sort(byStart)) {
    const date = dayOf(item);
    const list = days.get(date);
    if (list) list.push(item);
    else days.set(date, [item]);
  }
  return [...days].map(([date, list]) => ({ date, items: list })).sort((a, b) => a.date.localeCompare(b.date));
}

const live: ReadonlySet<ScheduleStatus> = new Set(["held", "pendingPayment", "confirmed"]);

export type Phase = "ended" | "ongoing" | "ahead" | "void";

/** Where an item stands at a moment. `void`: it will not take place for this customer. */
export function phaseOf(item: ScheduleItem, nowMs: number): Phase {
  if (item.status === "cancelled" || item.status === "expired") return "void";
  if (Date.parse(item.endsAt) <= nowMs || !live.has(item.status)) return "ended";
  return Date.parse(item.startsAt) <= nowMs ? "ongoing" : "ahead";
}

/** An unpaid hold or order that can still be completed. */
export function isPending(item: ScheduleItem, nowMs: number): boolean {
  return (
    (item.status === "held" || item.status === "pendingPayment") &&
    item.deadlineAt !== null &&
    Date.parse(item.deadlineAt) > nowMs
  );
}

/**
 * Where the "now" line goes in a day's list: before the first item that has not started.
 * An item in progress stays above the line.
 */
export function nowIndex(items: readonly ScheduleItem[], nowMs: number): number {
  const index = items.findIndex((item) => Date.parse(item.startsAt) > nowMs);
  return index === -1 ? items.length : index;
}

export type DaySummary = { total: number; matches: number; pitches: number; attention: boolean };

/** What a square of the month shows. Cancelled and expired items are not counted. */
export function summarize(items: readonly ScheduleItem[]): DaySummary {
  const counted = items.filter((item) => item.status !== "cancelled" && item.status !== "expired");
  return {
    total: counted.length,
    matches: counted.filter((item) => item.kind === "match").length,
    pitches: counted.filter((item) => item.kind === "pitch").length,
    attention: items.some((item) => item.notice !== null),
  };
}

/** Cancelled by staff, or with its match: its owner has to hear about it. */
export function calledOff(item: Pick<ScheduleItem, "status" | "notice">): boolean {
  return item.status === "cancelled" && (item.notice === "cancelledByStaff" || item.notice === "matchCancelled");
}

/**
 * A hold that ended before it became a booking: its time ran out, or its owner gave it up. One
 * that staff called off is a cancellation like any other, whatever it was before.
 */
export function neverConfirmed(item: Pick<ScheduleItem, "status" | "notice" | "confirmedAt">): boolean {
  return item.status === "expired" || (item.status === "cancelled" && item.confirmedAt === null && !calledOff(item));
}

/**
 * The past and cancelled bookings, latest first, with those staff called off among them. The
 * server leaves these out of the past until their time is over, because it counts them as
 * upcoming with a notice; `around` is where they come from.
 */
export function withCalledOff(
  past: readonly ScheduleItem[],
  around: readonly ScheduleItem[],
  nowMs: number,
): ScheduleItem[] {
  const listed = new Set(past.map((item) => item.id));
  const added = around.filter((item) => calledOff(item) && Date.parse(item.endsAt) > nowMs && !listed.has(item.id));
  return added.length === 0 ? [...past] : [...past, ...added].sort((a, b) => byStart(b, a));
}

/** Items staff moved or cancelled that have not taken place yet: shown first, always. */
export function needingAttention(items: readonly ScheduleItem[], nowMs: number): ScheduleItem[] {
  return items.filter((item) => item.notice !== null && Date.parse(item.endsAt) > nowMs).sort(byStart);
}

export type UpcomingSplit = { next: ScheduleItem | null; rest: ScheduleItem[] };

/** Confirmed items still ahead or in progress, the nearest one apart. */
export function splitUpcoming(items: readonly ScheduleItem[], nowMs: number): UpcomingSplit {
  const ahead = items
    .filter((item) => item.status === "confirmed" && Date.parse(item.endsAt) > nowMs)
    .sort(byStart);
  const [next = null, ...rest] = ahead;
  return { next, rest };
}
