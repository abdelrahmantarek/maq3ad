"use client";

import { useSyncExternalStore } from "react";
import { firstFlags } from "./flags-first.generated";

type Flags = Readonly<Record<string, string>>;

let all: Flags | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** The flags of every country are fetched once, when a list of countries is first wanted. */
export function loadFlags(): void {
  loading ??= import("./flags.generated").then(
    (module) => {
      all = module.flags;
      for (const listener of listeners) listener();
    },
    () => {
      loading = null;
    },
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useFlags = (): Flags | null =>
  useSyncExternalStore(
    subscribe,
    () => all,
    () => null,
  );

export const hasFirstFlag = (country: string): boolean => country in firstFlags;

/** A flag, or its empty frame until the drawing is there. Decoration: the name stands beside it. */
export function Flag({ country, flags }: { country: string; flags: Flags | null }) {
  const drawing = firstFlags[country] ?? flags?.[country];
  return drawing ? (
    <span className="mqc-flag" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawing }} />
  ) : (
    <span className="mqc-flag" aria-hidden="true" />
  );
}
