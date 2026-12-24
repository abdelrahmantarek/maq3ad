/** The customer's schedule, exactly as in docs/api-contract.md section 5. */
import type { Locale } from "@/i18n/config";
import type { ChangeNotice, Localized } from "./booking-types";

export type ScheduleKind = "match" | "pitch";

export type ScheduleStatus =
  | "held"
  | "pendingPayment"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "expired"
  | "noShow";

export type ScheduleItem = {
  kind: ScheduleKind;
  /** Ticket order id or pitch booking id. */
  id: string;
  code: string;
  status: ScheduleStatus;
  title: Localized;
  subtitle: Localized;
  place: { name: Localized; city: Localized };
  startsAt: string;
  endsAt: string;
  timeZone: string;
  /** Tickets or slots. */
  quantity: number;
  totalMinor: number;
  currency: "SAR";
  /** Hold or payment deadline while unpaid. */
  deadlineAt: string | null;
  notice: ChangeNotice["kind"] | null;
  /** Site path without the locale. */
  path: string;
};

export type ScheduleScope = "upcoming" | "past" | "all";

export type ScheduleQuery = {
  /** YYYY-MM-DD in the place's time zone, inclusive. */
  from?: string;
  to?: string;
  scope?: ScheduleScope;
  page?: number;
  pageSize?: number;
};

export type SchedulePage = {
  items: ScheduleItem[];
  total: number;
  page: number;
  pageSize: number;
  serverTime: string;
};

export type NextItem = { item: ScheduleItem | null; serverTime: string };
export type PendingItems = { items: ScheduleItem[]; serverTime: string };
export type CalendarFeed = { active: boolean; createdAt: string | null };
export type ItemRef = { kind: ScheduleKind; id: string };

export interface ScheduleApi {
  list(query: ScheduleQuery, signal?: AbortSignal): Promise<SchedulePage>;
  next(signal?: AbortSignal): Promise<NextItem>;
  pending(signal?: AbortSignal): Promise<PendingItems>;
  /** When the booking behind an item was confirmed; null when it never was. */
  confirmedAt(ref: ItemRef): Promise<string | null>;
  /** Address of the .ics file of one item, or of everything upcoming, in the site's language. Null in mock mode. */
  fileHref(locale: Locale, ref?: ItemRef): string | null;
  /** The same file as a blob, for when there is no address to link to. */
  file(locale: Locale, ref?: ItemRef): Promise<Blob>;
  feed(signal?: AbortSignal): Promise<CalendarFeed>;
  /** Creates or rotates the private link; the address is shown once. */
  createFeed(): Promise<{ url: string }>;
  deleteFeed(): Promise<void>;
}
