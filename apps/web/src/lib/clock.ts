"use client";

import { useLayoutEffect, useReducer, useSyncExternalStore } from "react";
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

/** Moves a running clock to this instant, for everyone who reads it, and then tells the caller. */
function catchUp(done: () => void): void {
  if (current === null || current === serverNow()) return;
  if (timer) clearTimeout(timer);
  tick();
  done();
}

/**
 * The server's time in milliseconds, refreshed every second, or `null` before the page is
 * live in the browser (prerendered HTML has no "now"): render reserved space for `null`.
 *
 * The time read last can be a second old, which would show ten minutes that begin now as
 * 10:01. Whoever joins a running clock therefore moves it to this instant before anything is
 * painted; so does a new `since`, for a component that starts counting to another moment.
 */
export function useNow(since?: string): number | null {
  const [, renderAgain] = useReducer((times: number) => times + 1, 0);
  useLayoutEffect(() => catchUp(renderAgain), [since]);
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
