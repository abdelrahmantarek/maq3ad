"use client";

import { useEffect, useEffectEvent, useState } from "react";

/** Reads once in the browser what the page was built without; `reload` is for its error state. */
export function useLate<T extends object>(read: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<{ error: unknown; attempt: number } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ask = useEffectEvent(read);

  useEffect(() => {
    let wanted = true;
    ask().then(
      (answer) => {
        if (wanted) setData(answer);
      },
      (error: unknown) => {
        if (wanted) setProblem({ error, attempt });
      },
    );
    return () => {
      wanted = false;
    };
  }, [attempt]);

  return {
    data,
    error: problem?.error ?? null,
    busy: problem !== null && problem.attempt !== attempt,
    reload: () => setAttempt((n) => n + 1),
  };
}
