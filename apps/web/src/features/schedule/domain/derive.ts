import type { Localized, PitchBooking, Sport, TicketOrder } from "../api/booking-types";
import type { ScheduleItem, ScheduleScope } from "../api/types";
import { calledOff } from "./agenda";

/**
 * How the server builds the schedule out of ticket orders and pitch bookings
 * (docs/api-contract.md section 5); the mock uses it on the bookings kept in the browser.
 */

const MATCH_MINUTES = 120;

const sportNames: Record<Sport, Localized> = {
  football5: { ar: "كرة قدم خماسية", en: "Five-a-side football" },
  football7: { ar: "كرة قدم سباعية", en: "Seven-a-side football" },
  padel: { ar: "بادل", en: "Padel" },
  tennis: { ar: "تنس", en: "Tennis" },
  basketball: { ar: "كرة سلة", en: "Basketball" },
};

const join = (a: Localized, b: Localized | null): Localized =>
  b ? { ar: `${a.ar} · ${b.ar}`, en: `${a.en} · ${b.en}` } : a;

function noticeOf(booking: Pick<TicketOrder, "changeNotice">): ScheduleItem["notice"] {
  const notice = booking.changeNotice;
  if (!notice) return null;
  const isCancellation = notice.kind === "cancelledByStaff" || notice.kind === "matchCancelled";
  return notice.needsAnswer || isCancellation ? notice.kind : null;
}

const passed = (iso: string | null, nowMs: number) => iso !== null && Date.parse(iso) <= nowMs;

export function fromTicketOrder(order: TicketOrder, nowMs: number): ScheduleItem {
  const { match } = order;
  const unpaid = order.status === "pendingPayment";
  const status = unpaid && passed(order.paymentDueAt, nowMs) ? "expired" : order.status;
  return {
    kind: "match",
    id: order.id,
    code: order.code,
    status,
    title: {
      ar: `${match.home.name.ar} × ${match.away.name.ar}`,
      en: `${match.home.name.en} v ${match.away.name.en}`,
    },
    subtitle: join(match.competition.name, match.round),
    place: { name: match.stadium.name, city: match.stadium.city },
    startsAt: match.kickoffAt,
    endsAt: new Date(Date.parse(match.kickoffAt) + MATCH_MINUTES * 60_000).toISOString(),
    timeZone: match.stadium.timeZone,
    quantity: order.seats.length,
    totalMinor: order.pricing.totalMinor,
    currency: "SAR",
    deadlineAt: status === "pendingPayment" ? order.paymentDueAt : null,
    confirmedAt: order.confirmedAt,
    notice: noticeOf(order),
    path: `/bookings/tickets/${order.id}`,
  };
}

export function fromPitchBooking(booking: PitchBooking, nowMs: number): ScheduleItem {
  const deadline =
    booking.status === "held"
      ? booking.holdExpiresAt
      : booking.status === "pendingPayment"
        ? booking.paymentDueAt
        : null;
  let status = booking.status;
  if (passed(deadline, nowMs)) status = "expired";
  else if (status === "confirmed" && passed(booking.endsAt, nowMs)) status = "completed";
  return {
    kind: "pitch",
    id: booking.id,
    code: booking.code,
    status,
    title: booking.pitch.name,
    subtitle: join(sportNames[booking.pitch.sport], booking.pitch.facility.name),
    place: { name: booking.pitch.facility.name, city: booking.pitch.facility.area.name },
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    timeZone: booking.timeZone,
    quantity: booking.slots,
    totalMinor: booking.pricing.totalMinor,
    currency: "SAR",
    deadlineAt: status === "expired" ? null : deadline,
    confirmedAt: booking.confirmedAt,
    notice: noticeOf(booking),
    path: `/bookings/pitches/${booking.id}`,
  };
}

/** Not over yet and still going to happen (or still payable). */
export function isUpcoming(item: ScheduleItem, nowMs: number): boolean {
  const live = item.status === "confirmed" || item.status === "held" || item.status === "pendingPayment";
  // One that staff cancelled stays in front of its owner until its time has passed.
  return (live || calledOff(item)) && Date.parse(item.endsAt) > nowMs;
}

export function inScope(items: ScheduleItem[], scope: ScheduleScope, nowMs: number): ScheduleItem[] {
  const start = (item: ScheduleItem) => Date.parse(item.startsAt);
  if (scope === "past") {
    return items.filter((item) => !isUpcoming(item, nowMs)).sort((a, b) => start(b) - start(a));
  }
  const kept = scope === "upcoming" ? items.filter((item) => isUpcoming(item, nowMs)) : [...items];
  return kept.sort((a, b) => start(a) - start(b));
}
