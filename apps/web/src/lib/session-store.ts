import { api, isMock, mockDelay, mockKeys, mockRead, mockWrite } from "@/lib/api";
import type { Locale } from "@/i18n/config";
import { TERMS_VERSION } from "./legal";

/* Types copied from docs/api-contract.md, sections 1 and 2. */
export type User = {
  id: string;
  kind: "guest" | "member";
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  locale: Locale;
  marketingConsent: boolean;
  createdAt: string;
};
export type LegalInfo = { termsVersion: string; dataCountry: string; transferConsentRequired: boolean };
export type SessionInfo = { user: User | null; demo: boolean; legal: LegalInfo; serverTime: string };
export type Contact = { name: string; phone: string };
export type Acceptance = { terms: true; termsVersion: string; dataTransfer?: boolean };

export type SessionState = {
  /** "loading" until the first answer; "error" when the server could not be asked. */
  status: "loading" | "ready" | "error";
  user: User | null;
  demo: boolean;
  legal: LegalInfo;
};

/** Until the server says otherwise the site behaves as a demo: nothing real is asked for. */
export const initialSession: SessionState = {
  status: "loading",
  user: null,
  demo: true,
  legal: { termsVersion: TERMS_VERSION, dataCountry: "EG", transferConsentRequired: false },
};

/** Mock mode only: overrides of `demo` and `legal`, to try the site as another deployment. */
export const mockSessionConfigKey = "session-config";

async function fetchSession(): Promise<SessionInfo> {
  if (!isMock) return api<SessionInfo>("/auth/session");
  await mockDelay(120);
  const config = mockRead<{ demo?: boolean; legal?: Partial<LegalInfo> }>(mockSessionConfigKey, {});
  return {
    user: mockRead<User | null>(mockKeys.user, null),
    demo: config.demo ?? true,
    legal: { ...initialSession.legal, ...config.legal },
    serverTime: new Date().toISOString(),
  };
}

async function createGuest(): Promise<User> {
  if (!isMock) return (await api<{ user: User }>("/auth/guest", { method: "POST" })).user;
  await mockDelay(120);
  const existing = mockRead<User | null>(mockKeys.user, null);
  if (existing) return existing;
  const user: User = {
    id: crypto.randomUUID(),
    kind: "guest",
    name: null,
    email: null,
    emailVerified: false,
    phone: null,
    locale: document.documentElement.lang === "en" ? "en" : "ar",
    marketingConsent: false,
    createdAt: new Date().toISOString(),
  };
  mockWrite(mockKeys.user, user);
  return user;
}

let state = initialSession;
const listeners = new Set<() => void>();

function set(next: SessionState): void {
  state = next;
  for (const listener of listeners) listener();
}

export function getSession(): SessionState {
  return state;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* Signing in or out in one tab updates the others. */
let channel: BroadcastChannel | null = null;

export function openSessionChannel(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const opened = new BroadcastChannel("mq-session");
  opened.onmessage = () => void refreshSession();
  channel = opened;
  return () => {
    opened.close();
    if (channel === opened) channel = null;
  };
}

let latest = 0;

/** Asks the server who the visitor is. Never creates a session and never throws. */
export async function refreshSession(): Promise<SessionState> {
  const turn = ++latest;
  let next: SessionState;
  try {
    const { user, demo, legal } = await fetchSession();
    next = { status: "ready", user, demo, legal };
  } catch {
    next = { ...state, status: "error" };
  }
  // A newer question, or a sign-in that finished meanwhile, knows better.
  if (turn === latest) set(next);
  return state;
}

/** Stores the user an auth or profile call returned (null after signing out). */
export function setSessionUser(user: User | null): void {
  latest++;
  set({ ...state, status: "ready", user });
  channel?.postMessage("changed");
}

let creating: Promise<User> | null = null;

/**
 * The visitor's user, creating a guest when there is none. Call it right before the first
 * action that needs a session (a hold, a booking), never when a page opens. Parallel calls
 * share one request. Throws `ApiError` when the server refuses.
 */
export function ensureSession(): Promise<User> {
  if (state.user) return Promise.resolve(state.user);
  creating ??= createGuest()
    .then((user) => {
      setSessionUser(user);
      return user;
    })
    .finally(() => {
      creating = null;
    });
  return creating;
}

/** For tests. */
export function resetSession(): void {
  state = initialSession;
  creating = null;
  latest = 0;
}
