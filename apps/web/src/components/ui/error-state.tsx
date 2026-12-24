"use client";

import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { ApiError } from "@/lib/api/problem";
import { cx } from "@/lib/cx";
import { useMessages } from "@/lib/messages";
import { Button } from "./button";
import { AlertIcon, RefreshIcon } from "./icons";

/**
 * The sentence to show for a failure. The server already answers in the visitor's language;
 * the site only words what the server could not say itself.
 */
export function errorText(error: unknown, t: Dictionary["common"]["errors"]): string {
  if (!(error instanceof ApiError)) return t.unexpected;
  if (error.code === "network_error") return t.network;
  if (error.status === 429) return error.message || t.rateLimited;
  return error.message || t.unexpected;
}

/** `const sentence = useErrorText()(error)`, for toasts and errors inside forms. */
export function useErrorText(): (error: unknown) => string {
  const t = useMessages("common").errors;
  return (error) => errorText(error, t);
}

/** A part that failed to load, with the way to try again. */
export function ErrorState({
  error,
  title,
  onRetry,
  busy = false,
  action,
  className,
}: {
  error?: unknown;
  title?: ReactNode;
  onRetry?: () => void;
  /** The retry is running. */
  busy?: boolean;
  /** Another way out, next to the retry button. */
  action?: ReactNode;
  className?: string;
}) {
  const t = useMessages("common");
  return (
    <div
      role="alert"
      className={cx(
        "arrive grid content-center justify-items-center gap-2 rounded-card border border-line bg-surface px-4 py-6 shadow-raised text-center md:gap-3 md:px-5 md:py-8",
        className,
      )}
    >
      <span className="mb-1 grid size-12 place-items-center rounded-full bg-danger-soft text-danger md:size-14">
        <AlertIcon className="size-6" />
      </span>
      <p className="text-lg font-bold">{title ?? t.errors.title}</p>
      <p className="max-w-prose text-sm text-muted">{errorText(error, t.errors)}</p>
      {onRetry || action ? (
        <div className="mt-1 flex flex-wrap justify-center gap-3">
          {onRetry ? (
            <Button variant="secondary" icon={<RefreshIcon />} busy={busy} onClick={onRetry}>
              {t.actions.retry}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
