"use client";

import { useSyncExternalStore } from "react";
import type { Localized } from "@/i18n/config";

/**
 * The city the visitor chose in the header. It narrows the lists of matches and pitches, and
 * stays in this browser: no request carries it. Listed on /cookies.
 */
const KEY = "mq:city";

const listeners = new Set<() => void>();
/** What was read last, so that the same text gives the same object. */
let last: { text: string | null; city: Localized | null } = { text: null, city: null };

function read(): Localized | null {
  let text: string | null = null;
  try {
    text = window.localStorage.getItem(KEY);
  } catch {
    // Storage is blocked: the choice holds until the page is left.
    return last.city;
  }
  if (text === last.text) return last.city;
  last = { text, city: parse(text) };
  return last.city;
}

function parse(text: string | null): Localized | null {
  if (!text) return null;
  try {
    const { ar, en } = JSON.parse(text) as Partial<Localized>;
    return typeof ar === "string" && typeof en === "string" && en ? { ar, en } : null;
  } catch {
    return null;
  }
}

export function chooseCity(city: Localized | null): void {
  const text = city && JSON.stringify({ ar: city.ar, en: city.en });
  try {
    if (text) window.localStorage.setItem(KEY, text);
    else window.localStorage.removeItem(KEY);
  } catch {
    last = { text, city };
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab chose.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The chosen city, or null for all of them; the page as it was built always shows all. */
export function useCity(): Localized | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
