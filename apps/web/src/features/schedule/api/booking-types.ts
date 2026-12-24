/**
 * TicketOrder and PitchBooking from docs/api-contract.md sections 3 and 4. The mock derives
 * the schedule from the bookings the ticket and pitch features keep under `mockKeys`.
 */
export type Localized = { ar: string; en: string };

type Team = { id: string; slug: string; name: Localized; short: string; colors: [string, string] };
type Competition = { id: string; slug: string; name: Localized };
type StadiumRef = { id: string; slug: string; name: Localized; city: Localized; timeZone: string };

export type MatchSummary = {
  id: string;
  slug: string;
  competition: Competition;
  round: Localized | null;
  home: Team;
  away: Team;
  stadium: StadiumRef;
  kickoffAt: string;
  salesStatus: "scheduled" | "onSale" | "soldOut" | "closed" | "finished" | "cancelled";
  salesOpenAt: string;
  salesCloseAt: string;
  fromTotalMinor: number | null;
  seatsLeft: number | null;
  currency: "SAR";
};

export type SeatLine = {
  seat: number;
  block: string;
  row: number;
  number: number;
  categoryId: number;
  priceMinor: number;
  feeMinor: number;
  totalMinor: number;
};
export type Pricing = { subtotalMinor: number; feesMinor: number; totalMinor: number; currency: "SAR" };
export type Contact = { name: string; phone: string };
export type PaymentInfo = {
  id: string;
  provider: "demo" | "onSite";
  status: "pending" | "succeeded" | "refunded" | "cancelled";
  amountMinor: number;
  currency: "SAR";
  attempts: number;
};
export type Ticket = {
  id: string;
  code: string;
  seat: SeatLine;
  status: "valid" | "used" | "cancelled";
  usedAt: string | null;
};
export type ChangeNotice = {
  kind: "moved" | "cancelledByStaff" | "matchRescheduled" | "matchCancelled";
  reason: string;
  at: string;
  previousStartsAt: string | null;
  needsAnswer: boolean;
};

export type TicketOrder = {
  id: string;
  code: string;
  status: "pendingPayment" | "confirmed" | "cancelled" | "expired";
  match: MatchSummary;
  seats: SeatLine[];
  pricing: Pricing;
  contact: Contact;
  payment: PaymentInfo | null;
  paymentDueAt: string | null;
  tickets: Ticket[];
  cancelDeadlineAt: string;
  canCancel: boolean;
  refundableMinor: number;
  refundedMinor: number | null;
  changeNotice: ChangeNotice | null;
  termsVersion: string;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  version: number;
  serverTime: string;
};

export type Sport = "football5" | "football7" | "padel" | "tennis" | "basketball";
type Area = { id: string; slug: string; name: Localized };
type Facility = {
  id: string;
  slug: string;
  name: Localized;
  area: Area;
  address: Localized;
  timeZone: string;
  amenities: ("parking" | "showers" | "lights" | "cafe" | "lockers" | "balls" | "ac" | "wifi")[];
};
type SlotPrice = { priceMinor: number; feeMinor: number; totalMinor: number };

export type PitchSummary = {
  id: string;
  slug: string;
  name: Localized;
  facility: Facility;
  sport: Sport;
  surface: "turf" | "hard" | "clay" | "wood";
  indoor: boolean;
  players: number;
  offPeak: SlotPrice;
  peak: SlotPrice;
  fromTotalMinor: number;
  feeRatePercent: number;
  currency: "SAR";
};

export type PitchBooking = {
  id: string;
  code: string;
  status: "held" | "pendingPayment" | "confirmed" | "cancelled" | "expired" | "completed" | "noShow";
  pitch: PitchSummary;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  slots: number;
  lines: ({ startsAt: string; localStart: string; peak: boolean } & SlotPrice)[];
  pricing: Pricing;
  contact: Contact | null;
  players: number | null;
  note: string | null;
  holdExpiresAt: string | null;
  paymentDueAt: string | null;
  payment: PaymentInfo | null;
  cancelDeadlineAt: string;
  cancellableAfterPayment: boolean;
  canCancel: boolean;
  canReschedule: boolean;
  refundableMinor: number;
  refundedMinor: number | null;
  changeNotice: ChangeNotice | null;
  termsVersion: string | null;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  version: number;
  serverTime: string;
};
