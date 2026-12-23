"use client";

import { useSyncExternalStore } from "react";
import { api, isApiError } from "@/lib/api";
import { getSession, refreshSession, subscribeSession } from "@/lib/session-store";

/* True between an answer that said "not signed in" to a member and the next sign-in or booking. */
let ended = false;
const listeners = new Set<() => void>();

/** The site believed someone was here and the server disagreed: signed out elsewhere, or expired. */
async function checkSession(): Promise<void> {
  const before = getSession().user;
  if (!before) return;
  const { status, user } = await refreshSession();
  // A guest has no account to sign in to again: the page simply starts over.
  if (status !== "ready" || user || ended || before.kind !== "member") return;
  ended = true;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const stop = subscribeSession(() => {
    if (getSession().user) ended = false;
    listener();
  });
  return () => {
    listeners.delete(listener);
    stop();
  };
}

export function useSessionEnded(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => ended,
    () => false,
  );
}

/** Like `api`, for what only a known visitor may ask: a session that is over is noticed. */
export const visitorApi: typeof api = async (path, init) => {
  try {
    return await api(path, init);
  } catch (error) {
    if (isApiError(error, "unauthenticated")) void checkSession();
    throw error;
  }
};
