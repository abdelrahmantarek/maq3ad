"use client";

import { useLayoutEffect, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { useErrorText } from "@/components/ui/error-state";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { refreshSession } from "@/lib/session";
import { authApi } from "../api";
import { clearLinkSecret, useLinkSecret } from "../lib/use-link-secret";
import { Outcome } from "./ResetForm";

/** A press confirms, not the page view: mail scanners open links on their own. */
export function VerifyEmail() {
  const locale = useLocale();
  const t = useMessages("auth").verify;
  const errorText = useErrorText();
  const secret = useLinkSecret();
  const [state, setState] = useState<"idle" | "busy" | "done" | "bad" | { failure: string }>("idle");
  useLayoutEffect(() => () => setState("idle"), []);

  const toAccount = <LinkButton href={localePath(locale, "/account")}>{t.toAccount}</LinkButton>;
  if (state === "done") {
    return (
      <Outcome title={t.doneTitle} body={t.doneBody}>
        {toAccount}
      </Outcome>
    );
  }
  if (secret === undefined) return <Skeleton className="h-13" />;
  if (secret === null || state === "bad") {
    return (
      <Outcome title={t.badTitle} body={t.badBody}>
        {toAccount}
      </Outcome>
    );
  }

  async function confirm(link: { userId: string; token: string }) {
    setState("busy");
    try {
      await authApi.verifyEmail(link);
    } catch (error) {
      setState(isApiError(error, "invalid_token") ? "bad" : { failure: errorText(error) });
      return;
    }
    setState("done");
    clearLinkSecret();
    void refreshSession();
  }

  return (
    <div className="grid gap-4">
      {typeof state === "object" ? (
        <Notice tone="danger" live>
          {state.failure}
        </Notice>
      ) : null}
      <Button size="lg" busy={state === "busy"} onClick={() => void confirm(secret)}>
        {state === "busy" ? t.submitting : t.submit}
      </Button>
    </div>
  );
}
