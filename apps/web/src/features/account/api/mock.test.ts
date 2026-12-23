import { beforeEach, describe, expect, it, vi } from "vitest";
import { isApiError, mockClear, mockKeys, mockRead, mockWrite } from "@/lib/api";
import { mockAuth } from "@/features/auth/api/mock";
import type { RegisterInput, User } from "@/features/auth/api";
import { sampleBookings } from "@/features/schedule/api/samples";
import { mockSchedule } from "@/features/schedule/api/mock";
import { mockAccount } from "./mock";

vi.mock("@/lib/api/mock-store", async (original) => ({
  ...(await original<typeof import("@/lib/api/mock-store")>()),
  mockDelay: () => Promise.resolve(),
}));

const input: RegisterInput = {
  name: "Someone Real",
  email: "Fan@Example.com",
  password: "sample-pass-1",
  phone: "01001234567",
  locale: "ar",
  acceptance: { terms: true, termsVersion: "1" },
};

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "ok",
    (error: unknown) => (isApiError(error) ? error.code : String(error)),
  );

function beGuest(): User {
  const guest: User = {
    id: "guest-1",
    kind: "guest",
    name: null,
    email: null,
    emailVerified: false,
    phone: null,
    locale: "ar",
    marketingConsent: false,
    createdAt: "2026-12-01T00:00:00Z",
  };
  mockWrite(mockKeys.user, guest);
  return guest;
}

function book() {
  const { ticketOrders, pitchBookings } = sampleBookings(Date.now());
  mockWrite(mockKeys.ticketOrders, ticketOrders);
  mockWrite(mockKeys.pitchBookings, pitchBookings);
}

const linkOf = async (kind: "verifyEmail" | "resetPassword") => {
  const message = (await mockAuth.mailbox()).find((row) => row.kind === kind)!;
  const params = new URLSearchParams(message.path.split("#")[1]);
  return { userId: params.get("userId")!, token: params.get("token")! };
};

beforeEach(() => mockClear());

describe("pretend accounts", () => {
  it("upgrades a guest in place and keeps the bookings", async () => {
    const guest = beGuest();
    book();
    const { user } = await mockAuth.register(input);
    expect(user).toMatchObject({ id: guest.id, kind: "member", email: "fan@example.com", marketingConsent: false });
    expect((await mockSchedule.list({ scope: "all" })).total).toBe(14);
  });

  it("stores sample details instead of the name and phone that were typed", async () => {
    const { user } = await mockAuth.register(input);
    expect(user.name).not.toContain("Real");
    expect(user.phone).not.toContain("1234567");
    expect(await codeOf(mockAuth.register({ ...input, email: "me@mail.com" }))).toBe("already_member");
    await mockAuth.logout();
    expect(await codeOf(mockAuth.register({ ...input, email: "me@mail.com" }))).toBe("demo_email_only");
    expect(await codeOf(mockAuth.register(input))).toBe("email_taken");
  });

  it("moves a guest's bookings to the member who signs in", async () => {
    await mockAuth.register(input);
    await mockAuth.logout();
    expect(await codeOf(mockSchedule.list({}))).toBe("unauthenticated");
    beGuest();
    book();
    expect(await codeOf(mockAuth.login({ email: "fan@example.com", password: "wrong-pass-1" }))).toBe(
      "invalid_credentials",
    );
    await mockAuth.login({ email: "FAN@example.com", password: input.password });
    expect((await mockSchedule.list({ scope: "all" })).total).toBe(14);
    await mockAuth.logout();
    expect(mockRead(mockKeys.ticketOrders, [])).toEqual([]);
    await mockAuth.login({ email: "fan@example.com", password: input.password });
    expect((await mockSchedule.list({ scope: "all" })).total).toBe(14);
  });

  it("resets a password with a link that works once, and says nothing about unknown addresses", async () => {
    await mockAuth.register(input);
    await mockAuth.logout();
    expect(await codeOf(mockAuth.forgotPassword("nobody@example.com"))).toBe("ok");
    await mockAuth.forgotPassword("fan@example.com");
    const link = await linkOf("resetPassword");
    await mockAuth.resetPassword({ ...link, newPassword: "another-pass-2" });
    expect(await codeOf(mockAuth.resetPassword({ ...link, newPassword: "another-pass-3" }))).toBe("invalid_token");
    expect(await codeOf(mockAuth.login({ email: "fan@example.com", password: input.password }))).toBe(
      "invalid_credentials",
    );
    expect(await codeOf(mockAuth.login({ email: "fan@example.com", password: "another-pass-2" }))).toBe("ok");
  });

  it("confirms the e-mail address", async () => {
    await mockAuth.register(input);
    await mockAuth.verifyEmail(await linkOf("verifyEmail"));
    expect(mockRead<User | null>(mockKeys.user, null)?.emailVerified).toBe(true);
  });

  it("withdraws marketing consent and keeps the record of it", async () => {
    await mockAuth.register({ ...input, marketingConsent: true });
    const { user } = await mockAccount.update({ marketingConsent: false });
    expect(user.marketingConsent).toBe(false);
    const data = JSON.parse(await (await mockAccount.exportData()).text());
    expect(data.consents.map((row: { kind: string; granted: boolean }) => [row.kind, row.granted])).toEqual([
      ["terms", true],
      ["marketing", true],
      ["marketing", false],
    ]);
  });

  it("lists what deletion cancels and refunds, then forgets the person", async () => {
    await mockAuth.register(input);
    book();
    const preview = await mockAccount.deletionPreview();
    expect(preview.items.length).toBeGreaterThan(0);
    expect(preview.totalRefundMinor).toBe(preview.items.reduce((sum, item) => sum + item.refundMinor, 0));
    expect(preview.items.map((item) => item.code)).not.toContain("MQ-SMPL-AAA5");
    expect(await codeOf(mockAccount.deleteAccount({}))).toBe("password_required");
    expect(await codeOf(mockAccount.deleteAccount({ password: "nope" }))).toBe("invalid_credentials");
    await mockAccount.deleteAccount({ password: input.password });
    expect(mockRead(mockKeys.user, null)).toBeNull();
    expect(await codeOf(mockAuth.login({ email: "fan@example.com", password: input.password }))).toBe(
      "invalid_credentials",
    );
  });

  it("lets a guest leave without a password", async () => {
    beGuest();
    expect(await codeOf(mockAccount.deleteAccount({}))).toBe("ok");
  });
});

describe("pretend schedule", () => {
  it("answers next, pending and pages", async () => {
    beGuest();
    book();
    expect((await mockSchedule.next()).item?.code).toBe("ML-SMPL-BBB2");
    expect((await mockSchedule.pending()).items.map((item) => item.code)).toEqual(["MQ-SMPL-AAA3", "ML-SMPL-BBB3"]);
    const first = await mockSchedule.list({ scope: "past", page: 1, pageSize: 2 });
    const second = await mockSchedule.list({ scope: "past", page: 2, pageSize: 2 });
    expect(first.items).toHaveLength(2);
    expect(new Set([...first.items, ...second.items].map((item) => item.id)).size).toBe(4);
  });

  it("skips entries it cannot read", async () => {
    beGuest();
    mockWrite(mockKeys.ticketOrders, [{ nonsense: true }, null]);
    expect((await mockSchedule.list({ scope: "all" })).items).toEqual([]);
  });
});
