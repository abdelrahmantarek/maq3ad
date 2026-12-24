"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useErrorText } from "@/components/ui/error-state";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { isApiError, isMock, newRequestId } from "@/lib/api";
import { useLocale, useMessages } from "@/lib/messages";
import { useOnline } from "@/lib/online";

export type PayOutcome = "succeed" | "decline";

/** Refusing a booking on purpose is a tool for building the site. */
const canRefuse = isMock || process.env.NODE_ENV === "development";

export type ConfirmPanelProps = {
  totalMinor: number;
  currency?: string;
  /**
   * Calls POST /payments/{id}/demo and says how it ended. Reject with the API's error for
   * anything else. `requestId` stays the same when the same press is retried.
   */
  onPay: (outcome: PayOutcome, requestId: string) => Promise<"paid" | "declined">;
  /** Runs before the booking is confirmed; return false to stop it (an unticked consent box). */
  beforePay?: () => boolean;
  /** The deadline has passed or the order is no longer payable. Also hides "you can try again". */
  disabled?: boolean;
};

/**
 * The last step of a booking: one button that names the total. There is no payment provider yet, so
 * nothing here speaks of money that was paid, and there are no card fields and no payment logos.
 */
export function ConfirmPanel({ totalMinor, currency = "SAR", onPay, beforePay, disabled = false }: ConfirmPanelProps) {
  const t = useMessages("common").confirm;
  const locale = useLocale();
  const errorText = useErrorText();
  /** Without a connection a press could only fail; the bar at the top says why (OfflineBar). */
  const blocked = !useOnline() || disabled;
  const [state, setState] = useState<{ busy: PayOutcome | null; problem: "declined" | "failed" | null; text?: string }>({
    busy: null,
    problem: null,
  });
  const running = useRef(false);
  const intent = useRef<{ outcome: PayOutcome; id: string } | null>(null);

  async function pay(outcome: PayOutcome) {
    // A ref, not state: two quick presses arrive before the button re-renders as busy.
    if (running.current || blocked || beforePay?.() === false) return;
    running.current = true;
    if (intent.current?.outcome !== outcome) intent.current = { outcome, id: newRequestId() };
    setState({ busy: outcome, problem: null });
    try {
      const result = await onPay(outcome, intent.current.id);
      intent.current = null;
      // Paid: stay busy, the page is moving on to the booking.
      if (result === "paid") return;
      setState({ busy: null, problem: "declined" });
    } catch (error) {
      // Only an answer settles the press; without one, the next press must be the same request.
      const answered = isApiError(error) && error.status > 0 && error.status < 500;
      if (answered) intent.current = null;
      setState({ busy: null, problem: "failed", text: answered ? errorText(error) : t.failed });
    }
    running.current = false;
  }

  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-lg">{t.title}</h2>
        <p className="text-sm text-muted">{t.explain}</p>
      </div>
      {state.problem === "declined" && !disabled ? (
        <Notice tone="warn" title={t.declinedTitle} live>
          {t.declined}
        </Notice>
      ) : null}
      {state.problem === "failed" && !disabled ? (
        <Notice tone="danger" live>
          {state.text}
        </Notice>
      ) : null}
      <div className="grid gap-2.5">
        <Button size="lg" block disabled={blocked} busy={state.busy === "succeed"} onClick={() => pay("succeed")}>
          <span>
            <RichText
              text={t.button}
              values={{ total: <Price minor={totalMinor} currency={currency} locale={locale} /> }}
            />
          </span>
        </Button>
        {canRefuse ? (
          <Button
            variant="ghost"
            size="sm"
            className="justify-self-center"
            disabled={blocked}
            busy={state.busy === "decline"}
            onClick={() => pay("decline")}
          >
            {t.decline}
          </Button>
        ) : null}
      </div>
      <p role="status" className="sr-only">
        {state.busy ? t.busy : ""}
      </p>
    </section>
  );
}
