"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("popstate", notify);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("popstate", notify);
  };
}

/**
 * The page's query string, "" while prerendering. Unlike `useSearchParams` it does not turn
 * the component into a client-only one, so the prerendered content stays in place and is only
 * refined. The page also renders <UrlSearchSync> once, to hear about the router's changes.
 */
export function useUrlSearch(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
}

/** Goes inside <Suspense fallback={null}>: a link may change only the query of an open page. */
export function UrlSearchSync() {
  const params = useSearchParams();
  useEffect(notify, [params]);
  return null;
}

/** Changes the query string in place: no history entry and no request to the server. */
export function replaceUrlSearch(search: string): void {
  const { pathname, hash } = window.location;
  window.history.replaceState(null, "", `${pathname}${search}${hash}`);
  notify();
}
