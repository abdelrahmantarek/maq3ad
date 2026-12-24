import { mockDelay } from "@/lib/api";
import {
  feedTable,
  problem,
  randomToken,
  requireUser,
  sessionBookings,
} from "@/features/auth/api/mock-accounts";
import { isPending } from "../domain/agenda";
import { fromPitchBooking, fromTicketOrder, inScope } from "../domain/derive";
import { localParts } from "../domain/dates";
import { icsFile, uidOf } from "../domain/ics";
import type { PitchBooking, TicketOrder } from "./booking-types";
import type { ScheduleApi, ScheduleItem } from "./types";

/** Every booking of the session as schedule items; unreadable entries are skipped. */
function allItems(nowMs: number): ScheduleItem[] {
  const { ticketOrders, pitchBookings } = sessionBookings();
  const items: ScheduleItem[] = [];
  const add = (build: () => ScheduleItem) => {
    try {
      items.push(build());
    } catch {
      // Hand-edited or outdated storage must not take the page down.
    }
  };
  for (const order of ticketOrders) add(() => fromTicketOrder(order as TicketOrder, nowMs));
  for (const booking of pitchBookings) add(() => fromPitchBooking(booking as PitchBooking, nowMs));
  return items;
}

const serverTime = (nowMs: number) => new Date(nowMs).toISOString();

export const mockSchedule: ScheduleApi = {
  async list({ from, to, scope = "upcoming", page = 1, pageSize = 20 }) {
    await mockDelay();
    requireUser();
    const now = Date.now();
    const items = inScope(allItems(now), scope, now).filter((item) => {
      const day = localParts(item.startsAt, item.timeZone).date;
      return (!from || day >= from) && (!to || day <= to);
    });
    const size = Math.min(100, Math.max(1, pageSize));
    return {
      items: items.slice((page - 1) * size, page * size),
      total: items.length,
      page,
      pageSize: size,
      serverTime: serverTime(now),
    };
  },

  async next() {
    await mockDelay();
    requireUser();
    const now = Date.now();
    const item =
      inScope(allItems(now), "upcoming", now).find(
        (entry) => entry.status === "confirmed" && Date.parse(entry.startsAt) > now,
      ) ?? null;
    return { item, serverTime: serverTime(now) };
  },

  async pending() {
    await mockDelay();
    requireUser();
    const now = Date.now();
    const items = allItems(now)
      .filter((item) => isPending(item, now))
      .sort((a, b) => Date.parse(a.deadlineAt ?? "") - Date.parse(b.deadlineAt ?? ""));
    return { items, serverTime: serverTime(now) };
  },

  async confirmedAt({ kind, id }) {
    await mockDelay();
    requireUser();
    const { ticketOrders, pitchBookings } = sessionBookings();
    const rows = (kind === "match" ? ticketOrders : pitchBookings) as (TicketOrder | PitchBooking)[];
    const row = rows.find((booking) => booking.id === id);
    if (!row) throw problem(404, "not_found", "الحجز غير موجود.", "Booking not found.");
    return row.confirmedAt;
  },

  fileHref: () => null,

  async file(locale, ref) {
    await mockDelay();
    requireUser();
    const now = Date.now();
    const items = inScope(allItems(now), ref ? "all" : "upcoming", now).filter((item) =>
      ref ? item.kind === ref.kind && item.id === ref.id : item.status === "confirmed",
    );
    if (ref && items.length === 0) throw problem(404, "not_found", "الحجز غير موجود.", "Booking not found.");
    const note = locale === "en" ? "Demo booking: nothing was sold or charged." : "حجز تجريبي: لم يُبع أو يُخصم أي شيء.";
    const entries = items.map((item) => ({
      uid: uidOf(item),
      title: item.title[locale],
      location: `${item.place.name[locale]}, ${item.place.city[locale]}`,
      description: `${item.subtitle[locale]}\n${item.code}\n${note}`,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
    }));
    return new Blob([icsFile(entries, serverTime(now))], { type: "text/calendar;charset=utf-8" });
  },

  async feed() {
    await mockDelay();
    requireUser();
    const feed = feedTable.read();
    return { active: feed !== null, createdAt: feed?.createdAt ?? null };
  },

  async createFeed() {
    await mockDelay();
    requireUser();
    const token = randomToken();
    feedTable.write({ token, createdAt: new Date().toISOString() });
    return { url: `${window.location.origin}/api/app/v1/calendar/${token}.ics` };
  },

  async deleteFeed() {
    await mockDelay();
    requireUser();
    feedTable.write(null);
  },
};
