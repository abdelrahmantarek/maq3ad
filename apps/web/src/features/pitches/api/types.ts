/** Types of docs/api-contract.md, sections 1 and 4, as the server sends them. */

export type Localized = { ar: string; en: string };
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export const sports = ["football5", "football7", "padel", "tennis", "basketball"] as const;
export type Sport = (typeof sports)[number];
export type Surface = "turf" | "hard" | "clay" | "wood";
export type Amenity = "parking" | "showers" | "lights" | "cafe" | "lockers" | "balls" | "ac" | "wifi";

/** `city.en` is the same for every area of a city, so it is what a city filter compares. */
export type Area = { id: string; slug: string; name: Localized; city: Localized };
export type Facility = {
  id: string;
  slug: string;
  name: Localized;
  area: Area;
  address: Localized;
  timeZone: string;
  amenities: Amenity[];
};
export type SlotPrice = { priceMinor: number; feeMinor: number; totalMinor: number };

export type PitchSummary = {
  id: string;
  slug: string;
  name: Localized;
  facility: Facility;
  sport: Sport;
  surface: Surface;
  indoor: boolean;
  players: number;
  offPeak: SlotPrice;
  peak: SlotPrice;
  fromTotalMinor: number;
  feeRatePercent: number;
  currency: "SAR";
};

/** 0 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** `closes` may be "24:00" or run past midnight ("02:00"). */
export type OpeningHours = { weekday: Weekday; opens: string; closes: string };
export type PeakRule = { weekdays: number[]; from: string; to: string };

export type PitchDetail = PitchSummary & {
  description: Localized;
  openingHours: OpeningHours[];
  peakRules: PeakRule[];
  slotMinutes: number;
  maxSlots: number;
  policy: {
    holdMinutes: number;
    paymentMinutes: number;
    cancelUntilHoursBefore: number;
    bookAheadDays: number;
  };
  serverTime: string;
};

export type SlotStatus = "free" | "taken" | "past" | "blocked" | "mine";
export type Slot = {
  startsAt: string;
  endsAt: string;
  localStart: string;
  localEnd: string;
  status: SlotStatus;
  peak: boolean;
  priceMinor: number;
  feeMinor: number;
  totalMinor: number;
};
export type AvailabilityDay = { date: string; weekday: number; closed: boolean; slots: Slot[] };
export type Availability = {
  pitchId: string;
  timeZone: string;
  days: AvailabilityDay[];
  serverTime: string;
};

export type Contact = { name: string; phone: string };
export type Pricing = { subtotalMinor: number; feesMinor: number; totalMinor: number; currency: "SAR" };
export type Acceptance = { terms: true; termsVersion: string; dataTransfer?: boolean };
export type PaymentInfo = {
  id: string;
  provider: "demo" | "onSite";
  status: "pending" | "succeeded" | "refunded" | "cancelled";
  amountMinor: number;
  currency: "SAR";
  attempts: number;
};
export type ChangeNotice = {
  kind: "moved" | "cancelledByStaff" | "matchRescheduled" | "matchCancelled";
  reason: string;
  at: string;
  previousStartsAt: string | null;
  needsAnswer: boolean;
};

export type PitchBookingStatus =
  | "held"
  | "pendingPayment"
  | "confirmed"
  | "cancelled"
  | "expired"
  | "completed"
  | "noShow";

export type BookingLine = {
  startsAt: string;
  localStart: string;
  peak: boolean;
  priceMinor: number;
  feeMinor: number;
  totalMinor: number;
};

export type PitchBooking = {
  id: string;
  code: string;
  status: PitchBookingStatus;
  pitch: PitchSummary;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  slots: number;
  lines: BookingLine[];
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

export type PitchQuery = {
  sport?: Sport;
  areaId?: string;
  indoor?: boolean;
  q?: string;
  page?: number;
  pageSize?: number;
};
export type CreateBookingInput = { pitchId: string; startsAt: string; slots: number; requestId: string };
export type CheckoutInput = {
  contact: Contact;
  players?: number;
  note?: string;
  acceptance: Acceptance;
  requestId: string;
};
export type RescheduleInput = { startsAt: string; version: number; requestId: string };
export type DemoPaymentInput = { outcome: "succeed" | "decline"; requestId: string };
export type DemoPaymentResult = {
  payment: PaymentInfo;
  declined: boolean;
  subject: { kind: "tickets" | "pitch"; id: string; status: string };
};

type ReadOptions = { signal?: AbortSignal };

/** Implemented twice with the same signatures: http.ts (the API) and mock.ts. */
export type PitchesApi = {
  listAreas(options?: ReadOptions): Promise<Area[]>;
  listPitches(query?: PitchQuery, options?: ReadOptions): Promise<Paged<PitchSummary>>;
  getPitch(slug: string, options?: ReadOptions): Promise<PitchDetail>;
  getAvailability(
    pitchId: string,
    range: { from: string; days: number },
    options?: ReadOptions,
  ): Promise<Availability>;
  createBooking(input: CreateBookingInput): Promise<PitchBooking>;
  checkoutBooking(id: string, input: CheckoutInput): Promise<PitchBooking>;
  listBookings(page?: { page?: number; pageSize?: number }, options?: ReadOptions): Promise<Paged<PitchBooking>>;
  getBooking(id: string, options?: ReadOptions): Promise<PitchBooking>;
  /** What this customer last gave for a booking, of tickets or of a pitch; null when there is none. */
  previousContact(): Promise<Contact | null>;
  cancelBooking(id: string, input: { requestId: string; reason?: string }): Promise<PitchBooking>;
  acceptChange(id: string, input: { requestId: string }): Promise<PitchBooking>;
  rescheduleBooking(id: string, input: RescheduleInput): Promise<PitchBooking>;
  payDemo(paymentId: string, input: DemoPaymentInput): Promise<DemoPaymentResult>;
  /** Address of the QR image of a confirmed booking's reference. */
  qrSrc(id: string): Promise<string>;
  /** Address of the booking's iCalendar file, for a download link. */
  calendarHref(booking: PitchBooking, locale: "ar" | "en"): string;
};
