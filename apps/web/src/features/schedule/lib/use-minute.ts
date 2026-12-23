"use client";

import { useSyncExternalStore } from "react";
import { serverNow } from "@/lib/clock";

const MINUTE = 60_000;

function subscribe(listener: () => void): () => void {
  const timer = setInterval(listener, 5000);
  document.addEventListener("visibilitychange", listener);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", listener);
  };
}

/**
 * The start of the current minute on the server's clock, or `null` in prerendered HTML.
 * For lists and calendars, which change with the minute and need not repaint every second.
 */
export function useMinute(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(serverNow() / MINUTE) * MINUTE,
    () => null,
  );
}
