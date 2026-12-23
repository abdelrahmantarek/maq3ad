import { PLACE_TIME_ZONE, addDays, localParts, zonedInstant } from "../domain/dates";
import type {
  ChangeNotice,
  Localized,
  MatchSummary,
  PitchBooking,
  PitchSummary,
  Pricing,
  SeatLine,
  TicketOrder,
} from "./booking-types";

/**
 * One booking in every state a customer can meet, dated around `nowMs`. Used by the tests
 * and to look at the screens before anything has been booked; never added on its own.
 * Clubs, competitions and places are fictional.
 */
export type SampleBookings = { ticketOrders: TicketOrder[]; pitchBookings: PitchBooking[] };

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
const idOf = (group: number, index: number) =>
  `${String(group).padStart(8, "0")}-0000-4000-8000-${String(index).padStart(12, "0")}`;

const teams = {
  falcons: ["oasis-falcons", "صقور الواحة", "Oasis Falcons", "SQW", "#0f766e", "#f8fafc"],
  stars: ["marsa-stars", "نجوم المرسى", "Marsa Stars", "NJM", "#1e3a8a", "#fbbf24"],
  knights: ["plateau-knights", "فرسان الهضبة", "Plateau Knights", "FRH", "#b91c1c", "#f8fafc"],
  waves: ["harbour-waves", "أمواج الميناء", "Harbour Waves", "AMJ", "#0ea5e9", "#0c4a6e"],
  tigers: ["dune-tigers", "نمور الكثبان", "Dune Tigers", "NMR", "#ea580c", "#111827"],
  eagles: ["plain-eagles", "نسور السهل", "Plain Eagles", "NSR", "#15803d", "#f8fafc"],
} as const;
type TeamKey = keyof typeof teams;

const team = (key: TeamKey): MatchSummary["home"] => {
  const [slug, ar, en, short, first, second] = teams[key];
  return { id: `team-${slug}`, slug, name: { ar, en }, short, colors: [first, second] };
};

const cup = {
  id: "competition-silver-palm-cup",
  slug: "silver-palm-cup",
  name: { ar: "كأس النخلة الفضية", en: "Silver Palm Cup" },
};
const league = {
  id: "competition-eight-oases-league",
  slug: "eight-oases-league",
  name: { ar: "دوري الواحات الثماني", en: "Eight Oases League" },
};

function priced(priceMinor: number, count: number): { line: Omit<SeatLine, "seat" | "block" | "row" | "number" | "categoryId">; pricing: Pricing } {
  const feeMinor = Math.round(priceMinor * 0.05);
  return {
    line: { priceMinor, feeMinor, totalMinor: priceMinor + feeMinor },
    pricing: {
      subtotalMinor: priceMinor * count,
      feesMinor: feeMinor * count,
      totalMinor: (priceMinor + feeMinor) * count,
      currency: "EGP",
    },
  };
}

type OrderSpec = {
  index: number;
  code: string;
  home: TeamKey;
  away: TeamKey;
  competition: MatchSummary["competition"];
  round: Localized | null;
  kickoff: number;
  seats: number;
  priceMinor: number;
  status: TicketOrder["status"];
  paymentDueAt?: number;
  notice?: ChangeNotice;
  used?: boolean;
};

function order(spec: OrderSpec, now: number): TicketOrder {
  const { line, pricing } = priced(spec.priceMinor, spec.seats);
  const paid = spec.status === "confirmed" || spec.notice?.kind === "matchCancelled";
  const cancelDeadline = spec.kickoff - 48 * HOUR;
  const canCancel = spec.status === "confirmed" && (now < cancelDeadline || spec.notice?.needsAnswer === true);
  const seats: SeatLine[] = Array.from({ length: spec.seats }, (_, i) => ({
    seat: 4200 + spec.index * 40 + i,
    block: `1${String(spec.index + 4).padStart(2, "0")}`,
    row: 9,
    number: 14 + i,
    categoryId: 2,
    ...line,
  }));
  const id = idOf(1, spec.index);
  return {
    id,
    code: spec.code,
    status: spec.status,
    match: {
      id: idOf(3, spec.index),
      slug: `${teams[spec.home][0]}-${teams[spec.away][0]}-${localParts(spec.kickoff, PLACE_TIME_ZONE).date}`,
      competition: spec.competition,
      round: spec.round,
      home: team(spec.home),
      away: team(spec.away),
      stadium: {
        id: "stadium-grand-oasis",
        slug: "grand-oasis",
        name: { ar: "ملعب الواحة الكبير", en: "Grand Oasis Stadium" },
        city: { ar: "مدينة الواحة", en: "Oasis City" },
        timeZone: PLACE_TIME_ZONE,
      },
      kickoffAt: iso(spec.kickoff),
      salesStatus:
        spec.notice?.kind === "matchCancelled" ? "cancelled" : spec.kickoff + 2 * HOUR < now ? "finished" : "onSale",
      salesOpenAt: iso(spec.kickoff - 30 * 24 * HOUR),
      salesCloseAt: iso(spec.kickoff - HOUR),
      fromTotalMinor: 15_750,
      seatsLeft: 18_240,
      currency: "EGP",
    },
    seats,
    pricing,
    contact: { name: "زائر تجريبي", phone: "+201000000000" },
    payment: {
      id: idOf(5, spec.index),
      provider: "demo",
      status:
        spec.status === "confirmed"
          ? "succeeded"
          : spec.status === "pendingPayment"
            ? "pending"
            : paid
              ? "refunded"
              : "cancelled",
      amountMinor: pricing.totalMinor,
      currency: "EGP",
      attempts: paid ? 1 : 0,
    },
    paymentDueAt: spec.paymentDueAt === undefined ? null : iso(spec.paymentDueAt),
    tickets: paid
      ? seats.map((seat, i) => ({
          id: idOf(7, spec.index * 10 + i),
          code: `TK-DEM${spec.index}-SMP${i + 2}`,
          seat,
          status: spec.status === "cancelled" ? "cancelled" : spec.used ? "used" : "valid",
          usedAt: spec.used ? iso(spec.kickoff - HOUR) : null,
        }))
      : [],
    cancelDeadlineAt: iso(cancelDeadline),
    canCancel,
    refundableMinor: canCancel ? pricing.totalMinor : 0,
    refundedMinor: spec.status === "cancelled" && paid ? pricing.totalMinor : null,
    changeNotice: spec.notice ?? null,
    termsVersion: "sample",
    createdAt: iso(now - 26 * HOUR),
    confirmedAt: paid ? iso(now - 26 * HOUR) : null,
    cancelledAt: spec.status === "cancelled" ? iso(now - 3 * HOUR) : null,
    version: 1,
    serverTime: iso(now),
  };
}

type PitchKey = "nakheel5" | "marsa7" | "zaytoun" | "midan";

const pitches: Record<PitchKey, Pick<PitchSummary, "slug" | "name" | "sport" | "surface" | "indoor" | "players"> & {
  area: { slug: string; name: Localized };
  price: number;
}> = {
  nakheel5: {
    slug: "nakheel-5",
    name: { ar: "ملاعب النخيل", en: "Nakheel Pitches" },
    area: { slug: "nakheel", name: { ar: "حي النخيل", en: "Nakheel District" } },
    sport: "football5",
    surface: "turf",
    indoor: false,
    players: 10,
    price: 45_000,
  },
  marsa7: {
    slug: "marsa-7",
    name: { ar: "نادي المرسى", en: "Marsa Club" },
    area: { slug: "waterfront", name: { ar: "الواجهة البحرية", en: "Waterfront" } },
    sport: "football7",
    surface: "turf",
    indoor: false,
    players: 14,
    price: 70_000,
  },
  zaytoun: {
    slug: "zaytoun-padel",
    name: { ar: "بادل الزيتون", en: "Zaytoun Padel" },
    area: { slug: "zaytoun", name: { ar: "حي الزيتون", en: "Zaytoun District" } },
    sport: "padel",
    surface: "turf",
    indoor: true,
    players: 4,
    price: 40_000,
  },
  midan: {
    slug: "midan-basket",
    name: { ar: "صالة الميدان", en: "Midan Arena" },
    area: { slug: "centre", name: { ar: "وسط المدينة", en: "City Centre" } },
    sport: "basketball",
    surface: "wood",
    indoor: true,
    players: 10,
    price: 35_000,
  },
};

type BookingSpec = {
  index: number;
  code: string;
  pitch: PitchKey;
  starts: number;
  slots: number;
  status: PitchBooking["status"];
  deadline?: number;
  notice?: ChangeNotice;
};

function booking(spec: BookingSpec, now: number): PitchBooking {
  const source = pitches[spec.pitch];
  const { line, pricing } = priced(source.price, spec.slots);
  const paid = !["held", "pendingPayment", "expired"].includes(spec.status);
  const cancelDeadline = spec.starts - 6 * HOUR;
  const canCancel = spec.status === "confirmed" && (now < cancelDeadline || spec.notice?.needsAnswer === true);
  const summary: PitchSummary = {
    id: `pitch-${source.slug}`,
    slug: source.slug,
    name: source.name,
    facility: {
      id: `facility-${source.slug}`,
      slug: source.slug,
      name: source.name,
      area: { id: `area-${source.area.slug}`, ...source.area },
      address: source.area.name,
      timeZone: PLACE_TIME_ZONE,
      amenities: ["parking", "lights", "showers"],
    },
    sport: source.sport,
    surface: source.surface,
    indoor: source.indoor,
    players: source.players,
    offPeak: line,
    peak: line,
    fromTotalMinor: line.totalMinor,
    feeRatePercent: 5,
    currency: "EGP",
  };
  return {
    id: idOf(2, spec.index),
    code: spec.code,
    status: spec.status,
    pitch: summary,
    startsAt: iso(spec.starts),
    endsAt: iso(spec.starts + spec.slots * HOUR),
    timeZone: PLACE_TIME_ZONE,
    slots: spec.slots,
    lines: Array.from({ length: spec.slots }, (_, i) => ({
      startsAt: iso(spec.starts + i * HOUR),
      localStart: localParts(spec.starts + i * HOUR, PLACE_TIME_ZONE).time,
      peak: false,
      ...line,
    })),
    pricing,
    contact: spec.status === "held" ? null : { name: "زائر تجريبي", phone: "+201000000000" },
    players: null,
    note: null,
    holdExpiresAt: spec.status === "held" && spec.deadline ? iso(spec.deadline) : null,
    paymentDueAt: spec.status === "pendingPayment" && spec.deadline ? iso(spec.deadline) : null,
    payment: paid
      ? {
          id: idOf(6, spec.index),
          provider: "demo",
          status: spec.status === "cancelled" ? "refunded" : "succeeded",
          amountMinor: pricing.totalMinor,
          currency: "EGP",
          attempts: 1,
        }
      : null,
    cancelDeadlineAt: iso(cancelDeadline),
    cancellableAfterPayment: now < cancelDeadline,
    canCancel,
    canReschedule: canCancel,
    refundableMinor: canCancel ? pricing.totalMinor : 0,
    refundedMinor: spec.status === "cancelled" ? pricing.totalMinor : null,
    changeNotice: spec.notice ?? null,
    termsVersion: spec.status === "held" ? null : "sample",
    createdAt: iso(now - 20 * HOUR),
    confirmedAt: paid ? iso(now - 20 * HOUR) : null,
    cancelledAt: spec.status === "cancelled" ? iso(now - 5 * HOUR) : null,
    version: 1,
    serverTime: iso(now),
  };
}

const round = (ar: string, en: string): Localized => ({ ar, en });

export function sampleBookings(nowMs: number): SampleBookings {
  const today = localParts(nowMs, PLACE_TIME_ZONE).date;
  const at = (days: number, time: string) => zonedInstant(addDays(today, days), time, PLACE_TIME_ZONE);
  // The nearest booking starts on a full hour, two to three hours from now.
  const soon = Math.ceil(nowMs / HOUR) * HOUR + 2 * HOUR;
  const changed = (kind: ChangeNotice["kind"], reason: string, previous: number | null): ChangeNotice => ({
    kind,
    reason,
    at: iso(nowMs - 3 * HOUR),
    previousStartsAt: previous === null ? null : iso(previous),
    needsAnswer: kind === "moved" || kind === "matchRescheduled",
  });

  return {
    ticketOrders: [
      order({ index: 1, code: "MQ-SMPL-AAA2", home: "falcons", away: "stars", competition: cup, round: round("نصف النهائي", "Semi-final"), kickoff: at(3, "20:00"), seats: 2, priceMinor: 25_000, status: "confirmed" }, nowMs),
      order({ index: 2, code: "MQ-SMPL-AAA3", home: "knights", away: "waves", competition: league, round: round("الجولة ٩", "Round 9"), kickoff: at(9, "18:00"), seats: 3, priceMinor: 15_000, status: "pendingPayment", paymentDueAt: nowMs + 4 * 60_000 }, nowMs),
      order({ index: 3, code: "MQ-SMPL-AAA4", home: "tigers", away: "falcons", competition: league, round: round("الجولة ١٠", "Round 10"), kickoff: at(12, "21:00"), seats: 2, priceMinor: 40_000, status: "confirmed", notice: changed("matchRescheduled", "تعديل جدول البطولة", at(11, "21:00")) }, nowMs),
      order({ index: 4, code: "MQ-SMPL-AAA5", home: "eagles", away: "falcons", competition: league, round: round("الجولة ٧", "Round 7"), kickoff: at(-9, "19:00"), seats: 2, priceMinor: 15_000, status: "confirmed", used: true }, nowMs),
      order({ index: 5, code: "MQ-SMPL-AAA6", home: "stars", away: "tigers", competition: cup, round: round("دور المجموعات · الجولة ٣", "Group stage · Round 3"), kickoff: at(6, "17:00"), seats: 1, priceMinor: 25_000, status: "cancelled", notice: changed("matchCancelled", "أعمال صيانة في الملعب", null) }, nowMs),
      order({ index: 6, code: "MQ-SMPL-AAA7", home: "waves", away: "eagles", competition: league, round: round("الجولة ٨", "Round 8"), kickoff: at(4, "19:00"), seats: 4, priceMinor: 15_000, status: "expired" }, nowMs),
    ],
    pitchBookings: [
      booking({ index: 1, code: "ML-SMPL-BBB2", pitch: "nakheel5", starts: soon, slots: 1, status: "confirmed" }, nowMs),
      booking({ index: 2, code: "ML-SMPL-BBB3", pitch: "zaytoun", starts: at(2, "19:00"), slots: 2, status: "held", deadline: nowMs + 8 * 60_000 }, nowMs),
      booking({ index: 3, code: "ML-SMPL-BBB4", pitch: "marsa7", starts: at(5, "21:00"), slots: 2, status: "confirmed", notice: changed("moved", "صيانة إضاءة الملعب", at(5, "19:00")) }, nowMs),
      booking({ index: 4, code: "ML-SMPL-BBB5", pitch: "midan", starts: at(-6, "20:00"), slots: 1, status: "completed" }, nowMs),
      booking({ index: 5, code: "ML-SMPL-BBB6", pitch: "nakheel5", starts: at(7, "18:00"), slots: 1, status: "cancelled" }, nowMs),
      booking({ index: 6, code: "ML-SMPL-BBB7", pitch: "zaytoun", starts: at(-13, "17:00"), slots: 1, status: "noShow" }, nowMs),
      booking({ index: 7, code: "ML-SMPL-BBB8", pitch: "nakheel5", starts: at(8, "23:00"), slots: 2, status: "confirmed" }, nowMs),
      booking({ index: 8, code: "ML-SMPL-BBB9", pitch: "zaytoun", starts: at(3, "16:00"), slots: 1, status: "confirmed" }, nowMs),
    ],
  };
}
