import { ApiError, mockKeys, mockRead, mockWrite } from "@/lib/api";
import type { MailboxMessage, User } from "./types";

/**
 * The pretend server's account tables (mock mode only), shared by the auth and account
 * mocks. The signed-in visitor lives under `mockKeys.user`; bookings of the current session
 * live under the shared collections and are set aside here while their owner is signed out.
 */
export type StoredAccount = {
  user: User;
  salt: string;
  digest: string;
  /** Bookings of this member while nobody is signed in as them. */
  parked: { ticketOrders: unknown[]; pitchBookings: unknown[] };
};

export type StoredConsent = {
  userId: string;
  kind: "terms" | "marketing" | "dataTransfer";
  granted: boolean;
  version: string | null;
  locale: string;
  at: string;
};

type StoredMessage = MailboxMessage & { userId: string; token: string; expiresAt: string; used: boolean };

const keys = {
  accounts: "accounts",
  consents: "consents",
  mailbox: "mailbox",
  feed: "calendar-feed",
} as const;

export const accountsTable = {
  all: () => mockRead<StoredAccount[]>(keys.accounts, []),
  byEmail: (email: string) => accountsTable.all().find((row) => row.user.email === email) ?? null,
  byId: (id: string) => accountsTable.all().find((row) => row.user.id === id) ?? null,
  save(row: StoredAccount) {
    mockWrite(keys.accounts, [...accountsTable.all().filter((other) => other.user.id !== row.user.id), row]);
  },
  remove(id: string) {
    mockWrite(keys.accounts, accountsTable.all().filter((row) => row.user.id !== id));
  },
};

export const consentsTable = {
  of: (userId: string) => mockRead<StoredConsent[]>(keys.consents, []).filter((row) => row.userId === userId),
  add(...rows: StoredConsent[]) {
    mockWrite(keys.consents, [...mockRead<StoredConsent[]>(keys.consents, []), ...rows]);
  },
  forget(userId: string) {
    mockWrite(keys.consents, mockRead<StoredConsent[]>(keys.consents, []).filter((row) => row.userId !== userId));
  },
};

export const mailboxTable = {
  all: () => mockRead<StoredMessage[]>(keys.mailbox, []),
  send(kind: StoredMessage["kind"], userId: string) {
    const token = randomToken();
    const page = kind === "verifyEmail" ? "verify-email" : "reset-password";
    const message: StoredMessage = {
      id: randomToken().slice(0, 12),
      kind,
      path: `/${page}#userId=${encodeURIComponent(userId)}&token=${token}`,
      at: new Date().toISOString(),
      userId,
      token,
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      used: false,
    };
    // A newer link replaces the earlier ones of the same kind.
    const others = mailboxTable.all().filter((row) => row.userId !== userId || row.kind !== kind);
    mockWrite(keys.mailbox, [message, ...others]);
  },
  /** Consumes a link; each works once and for an hour. */
  redeem(kind: StoredMessage["kind"], userId: string, token: string): boolean {
    const rows = mailboxTable.all();
    const match = rows.find((row) => row.kind === kind && row.userId === userId && row.token === token);
    if (!match || match.used || Date.parse(match.expiresAt) < Date.now()) return false;
    mockWrite(keys.mailbox, rows.map((row) => (row === match ? { ...row, used: true } : row)));
    return true;
  },
  forget(userId: string) {
    mockWrite(keys.mailbox, mailboxTable.all().filter((row) => row.userId !== userId));
  },
};

export const feedTable = {
  read: () => mockRead<{ token: string; createdAt: string } | null>(keys.feed, null),
  write: (value: { token: string; createdAt: string } | null) => mockWrite(keys.feed, value),
};

export function currentUser(): User | null {
  return mockRead<User | null>(mockKeys.user, null);
}

export function requireUser(): User {
  const user = currentUser();
  if (!user) throw problem(401, "unauthenticated", "سجّل الدخول للمتابعة.", "Sign in to continue.");
  return user;
}

export function setCurrentUser(user: User | null): void {
  mockWrite(mockKeys.user, user);
  if (user?.kind === "member") {
    const row = accountsTable.byId(user.id);
    if (row) accountsTable.save({ ...row, user });
  }
}

export function sessionBookings() {
  return {
    ticketOrders: mockRead<unknown[]>(mockKeys.ticketOrders, []),
    pitchBookings: mockRead<unknown[]>(mockKeys.pitchBookings, []),
  };
}

export function setSessionBookings(bookings: { ticketOrders: unknown[]; pitchBookings: unknown[] }): void {
  mockWrite(mockKeys.ticketOrders, bookings.ticketOrders);
  mockWrite(mockKeys.pitchBookings, bookings.pitchBookings);
}

export function randomToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export async function digestOf(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function problem(
  status: number,
  code: string,
  ar: string,
  en: string,
  extra: { params?: Record<string, unknown>; errors?: { field: string; code: string; message: string }[] } = {},
): ApiError {
  const language = typeof document === "undefined" ? "ar" : document.documentElement.lang;
  return new ApiError({ status, code, message: language === "en" ? en : ar, ...extra });
}
