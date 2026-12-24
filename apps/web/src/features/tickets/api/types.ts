import type { Localized, MatchSummary, Paged } from "@/features/matches/api";

/* Types copied from docs/api-contract.md, sections 1 and 3. */
export type { Localized, Paged };

export type Contact = { name: string; phone: string };
export type Acceptance = { terms: true; termsVersion: string; dataTransfer?: boolean };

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

export type TicketHold = {
  matchId: string;
  seats: SeatLine[];
  expiresAt: string;
  pricing: Pricing;
  cancelDeadlineAt: string;
  /** False once the deadline has passed: say so before payment. */
  cancellableAfterPayment: boolean;
  serverTime: string;
};

export type OrderStatus = "pendingPayment" | "confirmed" | "cancelled" | "expired";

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
  /** Accept the change, or cancel for a full refund. */
  needsAnswer: boolean;
};

export type TicketOrder = {
  id: string;
  code: string;
  status: OrderStatus;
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

export type NewTicketOrder = {
  matchId: string;
  requestId: string;
  /** The seats of the summary on screen, in any order, and the amount on the button. */
  seats: number[];
  totalMinor: number;
  contact: Contact;
  acceptance: Acceptance;
};

export type DemoPaymentResult = {
  payment: PaymentInfo;
  declined: boolean;
  subject: { kind: "tickets" | "pitch"; id: string; status: string };
};

export type TicketsApi = {
  /** `null` when there is no hold. */
  getHold(matchId: string, signal?: AbortSignal): Promise<TicketHold | null>;
  /** `seats` is the complete wanted set; all or nothing. */
  putHold(matchId: string, seats: number[]): Promise<TicketHold>;
  deleteHold(matchId: string): Promise<void>;
  /** Refuses with `hold_changed` when the hold is no longer for these seats and this total. */
  createOrder(order: NewTicketOrder): Promise<TicketOrder>;
  listOrders(page?: number, pageSize?: number): Promise<Paged<TicketOrder>>;
  getOrder(id: string, signal?: AbortSignal): Promise<TicketOrder>;
  cancelOrder(id: string, body: { requestId: string; reason?: string }): Promise<TicketOrder>;
  /** `version` is the one the visitor was shown: a change after it is not accepted unseen. */
  acceptChange(id: string, body: { requestId: string; version: number }): Promise<TicketOrder>;
  payDemo(paymentId: string, body: { outcome: "succeed" | "decline"; requestId: string }): Promise<DemoPaymentResult>;
  /** Address of a ticket's QR image. */
  qrSrc(ticketId: string): Promise<string>;
  /** Address of the order's iCalendar file, in the language of the page. */
  calendarHref(orderId: string, locale: "ar" | "en"): Promise<string>;
};
