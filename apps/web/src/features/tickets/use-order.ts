"use client";

import { useEffect, useState } from "react";
import { ticketsApi, type TicketOrder } from "./api";

/** One order, read again whenever the visitor comes back to the page. */
export function useOrder(id: string) {
  const [order, setOrder] = useState<TicketOrder | null>(null);
  const [problem, setProblem] = useState<{ error: unknown; attempt: number } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const load = () =>
      ticketsApi.getOrder(id, request.signal).then(
        (next) => {
          if (request.signal.aborted) return;
          setOrder(next);
          setProblem(null);
        },
        (error: unknown) => {
          if (!request.signal.aborted) setProblem({ error, attempt });
        },
      );
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      request.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, attempt]);

  return {
    order,
    /** Only when there is nothing to show; a failed refresh keeps the last state. */
    error: order === null ? (problem?.error ?? null) : null,
    busy: problem !== null && problem.attempt !== attempt,
    reload: () => setAttempt((n) => n + 1),
    /** Takes over the order another call answered with. */
    replace: setOrder,
  };
}
