"use client";

import { useRef, useState } from "react";
import { isApiError, newRequestId } from "@/lib/api";
import { ensureSession, setSessionUser } from "@/lib/session";

/** Whether the server may have acted without us hearing back, so the same id must be resent. */
function isUncertain(error: unknown): boolean {
  return !isApiError(error) || error.status === 0 || error.status >= 500;
}

/** Runs a call that needs a session, creating one first; renews it once if it has ended. */
export async function withSession<T>(call: () => Promise<T>): Promise<T> {
  await ensureSession();
  try {
    return await call();
  } catch (error) {
    if (!isApiError(error, "unauthenticated")) throw error;
    setSessionUser(null);
    await ensureSession();
    return call();
  }
}

/**
 * Runs one write at a time under one request id. Presses while it runs are ignored; after a
 * lost connection the same wish is sent with the same id, so it can never happen twice; a
 * different wish, or a definite answer, starts a new id.
 */
export function useIntent() {
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(false);
  const pending = useRef<{ wish: string; requestId: string } | null>(null);

  async function run<T>(name: string, wish: unknown, call: (requestId: string) => Promise<T>): Promise<T | undefined> {
    if (running.current) return undefined;
    running.current = true;
    setBusy(name);
    const key = JSON.stringify([name, wish]);
    if (pending.current?.wish !== key) pending.current = { wish: key, requestId: newRequestId() };
    try {
      const result = await call(pending.current.requestId);
      pending.current = null;
      return result;
    } catch (error) {
      if (!isUncertain(error)) pending.current = null;
      throw error;
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  /** `busy` is the name of the running write, or null. */
  return { busy, run };
}
