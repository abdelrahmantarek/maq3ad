import { addDays, instantOf, isoOf, localParts, weekdayOf } from "../domain/zoned-time";
import type { MockPitch } from "./mock-catalogue";
import type { AvailabilityDay, PeakRule, Slot, SlotStatus } from "./types";

/** The slot grid of a pitch, built from its opening hours in its own time zone. */

export type PlainSlot = Omit<Slot, "status">;

function isPeak(rules: PeakRule[], date: string, time: string): boolean {
  const weekday = weekdayOf(date);
  return rules.some((rule) => rule.weekdays.includes(weekday) && time >= rule.from && time < rule.to);
}

/** Every slot that starts within the opening hours of `date`; empty when the pitch is closed. */
export function slotsOfDay(pitch: MockPitch, date: string): PlainSlot[] {
  const hours = pitch.openingHours.find((entry) => entry.weekday === weekdayOf(date));
  if (!hours) return [];
  const zone = pitch.facility.timeZone;
  const length = pitch.slotMinutes * 60_000;
  const overnight = hours.closes <= hours.opens;
  const opens = instantOf(date, hours.opens, zone);
  const closes = instantOf(overnight ? addDays(date, 1) : date, hours.closes, zone);

  const slots: PlainSlot[] = [];
  for (let start = opens; start + length <= closes; start += length) {
    const startsAt = isoOf(start);
    const endsAt = isoOf(start + length);
    const local = localParts(startsAt, zone);
    const peak = isPeak(pitch.peakRules, local.date, local.time);
    slots.push({
      startsAt,
      endsAt,
      localStart: local.time,
      localEnd: localParts(endsAt, zone).time,
      peak,
      ...(peak ? pitch.peak : pitch.offPeak),
    });
  }
  return slots;
}

/** Stable number in [0, 1) for a text, so the made-up availability never changes by itself. */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Other people's bookings: busier at peak times. */
export function isTakenByOthers(pitch: MockPitch, slot: PlainSlot): boolean {
  return hash01(`${pitch.slug}|${slot.startsAt}`) < (slot.peak ? 0.45 : 0.2);
}

/** Two hours of maintenance a week, on a weekday that differs per pitch. */
export function isBlocked(pitch: MockPitch, date: string, slot: PlainSlot): boolean {
  const weekday = Math.floor(hash01(pitch.slug) * 5);
  return weekdayOf(date) === weekday && (slot.localStart === "12:00" || slot.localStart === "13:00");
}

export type Occupancy = {
  now: number;
  mine: ReadonlySet<string>;
  taken: ReadonlySet<string>;
};

export function statusOf(pitch: MockPitch, date: string, slot: PlainSlot, occupancy: Occupancy): SlotStatus {
  if (Date.parse(slot.startsAt) <= occupancy.now) return "past";
  if (occupancy.mine.has(slot.startsAt)) return "mine";
  if (isBlocked(pitch, date, slot)) return "blocked";
  if (occupancy.taken.has(`${pitch.id}|${slot.startsAt}`) || isTakenByOthers(pitch, slot)) return "taken";
  return "free";
}

export function dayOf(pitch: MockPitch, date: string, occupancy: Occupancy): AvailabilityDay {
  const slots = slotsOfDay(pitch, date);
  return {
    date,
    weekday: weekdayOf(date),
    closed: slots.length === 0,
    slots: slots.map((slot) => ({ ...slot, status: statusOf(pitch, date, slot, occupancy) })),
  };
}

/** The opening day a slot belongs to, which for hours after midnight is the day before. */
export function findSlot(pitch: MockPitch, startsAt: string): { date: string; index: number; slots: PlainSlot[] } | null {
  const local = localParts(startsAt, pitch.facility.timeZone);
  for (const date of [local.date, addDays(local.date, -1)]) {
    const slots = slotsOfDay(pitch, date);
    const index = slots.findIndex((slot) => slot.startsAt === startsAt);
    if (index >= 0) return { date, index, slots };
  }
  return null;
}
