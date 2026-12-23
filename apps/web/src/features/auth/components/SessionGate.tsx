"use client";

import type { ReactNode } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { refreshSession, useSession } from "@/lib/session";

/**
 * For pages about the visitor's own things: waits for the session answer, then shows
 * `none` to someone the server does not know yet. Opening such a page never creates a guest.
 */
export function SessionGate({ loading, none, children }: { loading: ReactNode; none: ReactNode; children: ReactNode }) {
  const { status, user } = useSession();
  if (user) return children;
  if (status === "loading") return loading;
  if (status === "error") return <ErrorState onRetry={() => void refreshSession()} />;
  return none;
}
