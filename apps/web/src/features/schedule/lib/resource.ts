"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

/**
 * Small cache for what belongs to the signed-in visitor (never prerendered). Parts of the
 * page that ask for the same key share one request and one answer; an earlier answer stays
 * on screen while a fresh one is on its way. Keys start with the user's id, so nobody sees
 * the data of whoever was signed in before.
 */
type Entry = { data: unknown; error: unknown; loading: boolean; startedAt: number };
export type Resource<T> = {
  /** Undefined until the first answer. */
  data: T | undefined;
  /** The last failure, cleared by the next success. */
  error: unknown;
  loading: boolean;
  reload: () => void;
};

const idle: Entry = { data: undefined, error: undefined, loading: false, startedAt: 0 };
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const shareWindow = 400;

function put(key: string, entry: Entry): void {
  entries.set(key, entry);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What to show under a new key until its own answer arrives: the answer of a related one. */
function seedOf(seed: string | undefined): Entry {
  const entry = seed === undefined ? undefined : entries.get(seed);
  return entry?.data === undefined ? idle : seeded(entry);
}

const seededEntries = new WeakMap<Entry, Entry>();

/** One object per source entry: a store snapshot must not change between two reads. */
function seeded(entry: Entry): Entry {
  let copy = seededEntries.get(entry);
  if (!copy) {
    copy = { data: entry.data, error: undefined, loading: true, startedAt: 0 };
    seededEntries.set(entry, copy);
  }
  return copy;
}

async function fetchInto(key: string, load: () => Promise<unknown>, force: boolean, seed?: string): Promise<void> {
  const before = entries.get(key) ?? seedOf(seed);
  if (!force && Date.now() - before.startedAt < shareWindow) return;
  const startedAt = Date.now();
  put(key, { ...before, loading: true, startedAt });
  // A newer request for the same key owns the entry: an older answer must not replace it.
  const current = () => entries.get(key)?.startedAt === startedAt;
  try {
    const data = await load();
    if (current()) put(key, { data, error: undefined, loading: false, startedAt });
  } catch (error) {
    if (current()) put(key, { data: before.data, error, loading: false, startedAt });
  }
}

/** Forgets every answer, after signing out or deleting the account. */
export function clearResources(): void {
  entries.clear();
  for (const listener of listeners) listener();
}

/** Loads `key` when it appears, when the page is shown again and when the tab gets focus. */
export function useResource<T>(key: string | null, load: () => Promise<T>, seed?: string): Resource<T> {
  const entry = useSyncExternalStore(
    subscribe,
    () => (key === null ? idle : (entries.get(key) ?? seedOf(seed))),
    () => idle,
  );
  const refresh = useEffectEvent((target: string) => void fetchInto(target, load, false, seed));

  useEffect(() => {
    if (key === null) return;
    refresh(key);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh(key);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [key]);

  return {
    data: entry.data as T | undefined,
    error: entry.error,
    loading: entry.loading,
    reload: () => {
      if (key !== null) void fetchInto(key, load, true);
    },
  };
}
