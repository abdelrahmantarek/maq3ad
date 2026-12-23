"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LockIcon } from "@/components/ui/icons";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { refreshSession, useSession } from "@/lib/session";
import { withReturnPath } from "../domain/return-path";
import { useSessionEnded } from "../lib/session-end";

/**
 * For pages about the visitor's own things: waits for the session answer, then shows
 * `none` to someone the server does not know yet. Opening such a page never creates a guest.
 */
export function SessionGate({ loading, none, children }: { loading: ReactNode; none: ReactNode; children: ReactNode }) {
  const { status, user } = useSession();
  const ended = useSessionEnded();
  if (user) return children;
  if (status === "loading") return loading;
  if (status === "error") return <ErrorState onRetry={() => void refreshSession()} />;
  return ended ? <SessionEnded /> : none;
}

/** Signed out from another device, or away too long: say so instead of showing an empty page. */
function SessionEnded() {
  // Every page with a gate already carries the schedule's texts.
  const t = useMessages("schedule").ended;
  const locale = useLocale();
  const path = usePathname();
  return (
    <div role="status">
      <EmptyState
        icon={<LockIcon />}
        title={t.title}
        action={<LinkButton href={withReturnPath(localePath(locale, "/login"), path)}>{t.action}</LinkButton>}
      >
        {t.body}
      </EmptyState>
    </div>
  );
}
