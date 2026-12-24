"use client";

import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { useErrorText } from "@/components/ui/error-state";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { refreshSession, useSession } from "@/lib/session";
import { authApi } from "../api";
import { clearLinkSecret, useForgetAnswer, useLinkSecret } from "../lib/use-link-secret";
import { Outcome } from "./ResetForm";

/** A press confirms, not the page view: mail scanners open links on their own. */
export function VerifyEmail() {
  const locale = useLocale();
  const t = useMessages("auth").verify;
  const errorText = useErrorText();
  const { status, demo } = useSession();
  const secret = useLinkSecret();
  const [state, setState] = useState<"idle" | "busy" | "done" | "bad" | { failure: string }>("idle");
  useForgetAnswer(() => setState("idle"));

  const toAccount = <LinkButton size="lg" href={localePath(locale, "/account")}>{t.toAccount}</LinkButton>;
  if (state === "done") {
    return (
      <Outcome title={t.doneTitle} body={t.doneBody}>
        {toAccount}
      </Outcome>
    );
  }
  const bad = secret === null || state === "bad";
  if (secret === undefined || (bad && status === "loading")) return <Skeleton className="h-13" />;
  if (secret === null || bad) {
    return (
      <Outcome title={t.badTitle} body={demo ? t.badBodyDemo : t.badBody}>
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
    <div className="arrive grid gap-3.5 md:gap-4">
      {typeof state === "object" ? (
        <Notice tone="danger" live>
          {state.failure}
        </Notice>
      ) : null}
      <Button size="lg" block busy={state === "busy"} onClick={() => void confirm(secret)}>
        {state === "busy" ? t.submitting : t.submit}
      </Button>
    </div>
  );
}
