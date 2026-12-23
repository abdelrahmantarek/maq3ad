"use client";

import { useEffectEvent, useLayoutEffect, useSyncExternalStore } from "react";
import { readLinkSecret } from "../domain/return-path";

export type LinkSecret = { userId: string; token: string };

function subscribe(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** The ids of the e-mailed link this page was opened with; `undefined` before the page is live. */
export function useLinkSecret(): LinkSecret | null | undefined {
  const source = useSyncExternalStore(
    subscribe,
    () => `${window.location.search}#${window.location.hash}`,
    () => undefined,
  );
  if (source === undefined) return undefined;
  const at = source.indexOf("#");
  return readLinkSecret({ search: source.slice(0, at), hash: source.slice(at + 1) });
}

/** Forgets the last answer when the page is left, and when a newer link is opened in the same tab. */
export function useForgetAnswer(forget: () => void): void {
  const onForget = useEffectEvent(forget);
  useLayoutEffect(() => {
    const listener = () => onForget();
    window.addEventListener("hashchange", listener);
    return () => {
      window.removeEventListener("hashchange", listener);
      listener();
    };
  }, []);
}

/** Takes a used secret out of the address bar and the history entry. */
export function clearLinkSecret(): void {
  window.history.replaceState(null, "", window.location.pathname);
}
