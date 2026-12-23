"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { isMock } from "@/lib/api";
import { serverNow } from "@/lib/clock";

/** Data a page was prerendered with, and when it was read. */
export type Snapshot<T> = { data: T; readAt: number };

const maxAge = 60_000;

/**
 * Starts from what the page was built with and asks the API again when that is old, so the
 * first paint never waits. A failed refresh keeps what is on screen; `error` is only for
 * a page that has nothing to show. In mock mode the browser holds the data, so it is asked.
 */
export function useLatest<T extends object>(snapshot: Snapshot<T> | null, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(snapshot?.data ?? null);
  const [problem, setProblem] = useState<{ error: unknown; attempt: number } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ask = useEffectEvent(load);
  const readAt = snapshot?.readAt ?? 0;

  useEffect(() => {
    if (attempt === 0 && !isMock && serverNow() - readAt < maxAge) return;
    let live = true;
    ask().then(
      (next) => {
        if (!live) return;
        setData(next);
        setProblem(null);
      },
      (error: unknown) => {
        if (live) setProblem({ error, attempt });
      },
    );
    return () => {
      live = false;
    };
  }, [attempt, readAt]);

  return {
    data,
    error: data === null ? (problem?.error ?? null) : null,
    /** A retry is on its way. */
    busy: problem !== null && problem.attempt !== attempt,
    reload: () => setAttempt((n) => n + 1),
  };
}
