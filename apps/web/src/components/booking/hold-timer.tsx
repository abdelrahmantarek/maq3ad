"use client";

import { useState, type ReactNode } from "react";
import { Countdown } from "@/components/ui/countdown";
import { ClockIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { useMessages } from "@/lib/messages";

export type HoldTimerProps = {
  /** `expiresAt`, `holdExpiresAt` or `paymentDueAt` from the API: a real deadline, never a made-up one. */
  expiresAt: string;
  /** What runs out: the temporary hold, or the time to pay. */
  kind: "hold" | "payment";
  /** Called once at the end: refetch, and disable what can no longer be done. */
  onExpire?: () => void;
  /** Shown with the "time is up" message, for example a button back to the seats. */
  expiredAction?: ReactNode;
  /** A single line for a bar or a header instead of a box. */
  compact?: boolean;
  className?: string;
};

/** The time left on a hold or a payment, then a plain explanation of what happened. */
export function HoldTimer({ expiresAt, ...rest }: HoldTimerProps) {
  // A new deadline is a new timer: it must not inherit "expired" from the last one.
  return <Timer key={expiresAt} expiresAt={expiresAt} {...rest} />;
}

function Timer({ expiresAt, kind, onExpire, expiredAction, compact = false, className }: HoldTimerProps) {
  const t = useMessages("common").hold;
  const [expired, setExpired] = useState(false);

  if (expired) {
    return (
      <Notice tone="warn" live action={expiredAction} className={className}>
        {kind === "hold" ? t.expiredHold : t.expiredPayment}
      </Notice>
    );
  }

  return (
    <div
      className={cx(
        "flex items-center gap-2.5 text-sm",
        !compact && "min-h-11 justify-between rounded-control border border-line-strong bg-accent-soft px-3.5 py-1 text-accent-text md:min-h-12 md:px-4 md:py-1.5",
        className,
      )}
    >
      <span className="flex items-center gap-2.5">
        <ClockIcon className={compact ? "text-accent-text" : undefined} />
        {kind === "hold" ? t.holdLabel : t.paymentLabel}
      </span>
      <Countdown
        to={expiresAt}
        announce
        onEnd={() => {
          setExpired(true);
          onExpire?.();
        }}
        className={compact ? "text-accent-text" : "text-xl"}
      />
    </div>
  );
}
