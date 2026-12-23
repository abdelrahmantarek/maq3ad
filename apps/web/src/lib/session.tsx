"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import {
  getSession,
  initialSession,
  openSessionChannel,
  refreshSession,
  subscribeSession,
  type SessionState,
} from "./session-store";

export { ensureSession, getSession, refreshSession, setSessionUser } from "./session-store";
export type {
  Acceptance,
  Contact,
  LegalInfo,
  SessionInfo,
  SessionState,
  User,
} from "./session-store";

/** Asks once who the visitor is, after the page is live; pages themselves stay prerendered. */
export function SessionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const closeChannel = openSessionChannel();
    void refreshSession();
    return closeChannel;
  }, []);
  return children;
}

/** `{ status, user, demo, legal }`. Prerendered HTML always sees `status: "loading"`. */
export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSession, () => initialSession);
}
