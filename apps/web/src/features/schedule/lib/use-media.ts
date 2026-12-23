"use client";

import { useSyncExternalStore } from "react";

/** Whether a media query matches; `false` in prerendered HTML. Prefer CSS where it can do the job. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
