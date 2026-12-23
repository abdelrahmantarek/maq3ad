"use client";

/**
 * When the last unpaid booking seen in this tab runs out, in milliseconds. After a reload it
 * lets the bar keep its place before the server has answered, so nothing moves under a
 * finger. A time and nothing else: no ids, no names. Gone with the tab.
 * Listed on /cookies.
 */
const KEY = "mq:pending-until";

export function readPendingHint(): number {
  try {
    return Number(window.sessionStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

export function writePendingHint(until: number | null): void {
  try {
    if (until === null) window.sessionStorage.removeItem(KEY);
    else window.sessionStorage.setItem(KEY, String(until));
  } catch {
    // Storage is blocked: the bar then takes its place when the answer arrives.
  }
}
