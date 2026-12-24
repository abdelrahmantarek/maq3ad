import { expect, type Page } from "@playwright/test";
import { digestOf } from "../src/features/auth/api/mock-accounts";
import type { User } from "../src/features/auth/api/types";
import { sampleBookings, type SampleBookings } from "../src/features/schedule/api/samples";

/* Prepares the mock's storage before the first page opens, once per test. */

export const memberPassword = "sample-pass-1";

export const guest: User = {
  id: "00000009-0000-4000-8000-000000000001",
  kind: "guest",
  name: null,
  email: null,
  emailVerified: false,
  phone: null,
  locale: "ar",
  marketingConsent: false,
  createdAt: "2026-12-01T09:00:00Z",
};

export const memberOf = (locale: User["locale"]): User => ({
  ...guest,
  id: "00000009-0000-4000-8000-000000000002",
  kind: "member",
  name: locale === "ar" ? "زائر" : "Visitor",
  email: "fan@example.com",
  phone: "+201000000000",
  locale,
});

export type Seed = {
  user?: User | null;
  /** `true`: one booking in every state. */
  bookings?: boolean | Partial<SampleBookings>;
  /** Stored as `mq-mock:session-config`: another kind of deployment. */
  config?: { demo?: boolean; legal?: { dataCountry?: string; transferConsentRequired?: boolean } };
};

export async function seed(page: Page, { user = null, bookings = false, config }: Seed): Promise<void> {
  const sample = bookings === true ? sampleBookings(Date.now()) : bookings || {};
  const rows: Record<string, unknown> = {
    user,
    "ticket-orders": sample.ticketOrders ?? [],
    "pitch-bookings": sample.pitchBookings ?? [],
  };
  if (user?.kind === "member") {
    const salt = "e2e";
    rows.accounts = [
      { user, salt, digest: await digestOf(memberPassword, salt), parked: { ticketOrders: [], pitchBookings: [] } },
    ];
  }
  if (config) rows["session-config"] = config;
  await page.addInitScript((entries) => {
    // Only before the first page: later navigations keep what the test has changed.
    if (localStorage.getItem("mq-e2e")) return;
    localStorage.setItem("mq-e2e", "1");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(`mq-mock:${key}`, JSON.stringify(value));
  }, rows);
}

/** Nothing sticks out sideways, whatever the width. */
/** On a phone the longer parts of the account wait behind their row; wider screens show them open. */
export async function openPart(page: Page, name: string): Promise<void> {
  if (isPhone(page)) await page.locator("#main:visible").getByRole("button", { name, exact: true }).click();
}

export async function expectNoSideScroll(page: Page): Promise<void> {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(0);
}

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
