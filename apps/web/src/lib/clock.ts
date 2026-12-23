"use client";

import { useSyncExternalStore } from "react";
import { serverNow } from "./server-time";

export { serverNow, syncClock } from "./server-time";

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let current: number | null = null;

function tick(): void {
  current = serverNow();
  for (const listener of listeners) listener();
  // Aim just past the next full second, so every countdown on the page changes together.
  timer = setTimeout(tick, 1000 - (current % 1000) + 5);
}

function wake(): void {
  if (document.visibilityState !== "visible" || listeners.size === 0) return;
  if (timer) clearTimeout(timer);
  tick();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", wake);
    timer = setTimeout(tick, 0);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    document.removeEventListener("visibilitychange", wake);
    if (timer) clearTimeout(timer);
    timer = null;
    current = null;
  };
}

/**
 * The server's time in milliseconds, refreshed every second, or `null` before the page is
 * live in the browser (prerendered HTML has no "now"): render reserved space for `null`.
 */
export function useNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
