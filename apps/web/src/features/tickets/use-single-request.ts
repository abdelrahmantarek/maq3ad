"use client";

import { useRef, useState } from "react";
import { isApiError, newRequestId } from "@/lib/api";

/**
 * Sends one request at a time. A second press while it runs does nothing, and after a lost
 * answer the next press repeats the same `requestId`, so the server does the work once.
 */
export function useSingleRequest() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const requestId = useRef<string | null>(null);

  /** The answer, or null when a request was already on its way. */
  async function send<T>(call: (requestId: string) => Promise<T>): Promise<T | null> {
    if (running.current) return null;
    running.current = true;
    requestId.current ??= newRequestId();
    setBusy(true);
    const settle = (answered: boolean) => {
      if (answered) requestId.current = null;
      running.current = false;
      setBusy(false);
    };
    try {
      const answer = await call(requestId.current);
      settle(true);
      return answer;
    } catch (error) {
      settle(isApiError(error) && error.status > 0 && error.status < 500);
      throw error;
    }
  }

  return { busy, send };
}
