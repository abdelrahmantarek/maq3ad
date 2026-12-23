import type { Locale } from "@/i18n/config";

/**
 * Version of the legal pages this build shows. It is sent with every consent, so the server
 * records exactly the text the visitor read; the server answers `terms_outdated` when its
 * own `legal.termsVersion` differs. Change both together, with the date below.
 */
export const TERMS_VERSION = "2026-12";

/** "Last updated" on the legal pages (a calendar date). */
export const LEGAL_UPDATED = "2026-12-23";

/** Stand-in visitor used while the site runs in demo mode; none of it belongs to anyone. */
export const sampleContact: Record<Locale, { name: string; phone: string }> = {
  ar: { name: "زائر تجريبي", phone: "+201000000000" },
  en: { name: "Demo Visitor", phone: "+201000000000" },
};
