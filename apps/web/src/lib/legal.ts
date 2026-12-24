import type { Locale } from "@/i18n/config";

/**
 * Version of the legal pages this build shows. It is sent with every consent, so the server
 * records exactly the text the visitor read; the server answers `terms_outdated` when its
 * own `legal.termsVersion` differs. Change both together, with the date below.
 */
export const TERMS_VERSION = "2026-12";

/** "Last updated" on the legal pages (a calendar date). */
export const LEGAL_UPDATED = "2026-12-24";

/**
 * The rules the legal pages and the home page state in words. They repeat the server's
 * defaults (`Ticketing`, `Pitches`, `Sessions` and `Retention` settings): a deployment that
 * changes one of those changes it here too, checks the sentence around it (Arabic nouns
 * follow the number) and publishes a new version. Screens that book something never read
 * this; they show the `policy` the server sends.
 */
export const statedRules = {
  minAge: 18,
  maxSeats: 6,
  holdMinutes: 10,
  paymentMinutes: 5,
  ticketCancelHours: 48,
  pitchCancelHours: 6,
  pitchMaxHours: 4,
  pitchAheadDays: 14,
  sessionDays: 30,
  memberSessionDays: 180,
  unpaidContactHours: 24,
  /** The daily clean-up may have just run when the hours above are over. */
  unpaidContactLatestHours: 48,
  finishedContactDays: 30,
  idleGuestDays: 30,
  inactiveAccountDays: 90,
  serverLogDays: 14,
  staffLogMonths: 12,
  backupDays: 30,
  replyDays: 6,
} as const;

/** A part of a legal page. Texts may hold {placeholders}: see components/legal/values.tsx. */
export type LegalSection = {
  /** Its anchor, the same in both languages. */
  id: string;
  title: string;
  text?: string[];
  list?: string[];
  table?: { head: string[]; rows: string[][] };
  after?: string[];
};

export type LegalDocument = {
  title: string;
  /** For search engines and shared links. */
  description: string;
  intro: string;
  sections: LegalSection[];
};

/**
 * Stand-in visitor used while the site runs in demo mode. The server requires a contact and
 * swaps it for a sample of its own, so never show this as what a booking will say. The number
 * comes from +44 7700 900000 to 900999, a range set aside for fiction: it is nobody's.
 */
export const sampleContact: Record<Locale, { name: string; phone: string }> = {
  ar: { name: "زائر تجريبي", phone: "+447700900000" },
  en: { name: "Demo Visitor", phone: "+447700900000" },
};
