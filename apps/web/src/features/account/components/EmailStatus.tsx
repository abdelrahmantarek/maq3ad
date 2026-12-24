"use client";

import { useState } from "react";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useErrorText } from "@/components/ui/error-state";
import { toast } from "@/components/ui/toast";
import { authApi } from "@/features/auth/api";
import { Mailbox } from "@/features/auth/components/Mailbox";
import { useMessages } from "@/lib/messages";
import { useSession, type User } from "@/lib/session";

export function EmailStatus({ user }: { user: User }) {
  const t = useMessages("account").email;
  const { demo } = useSession();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);

  async function resend() {
    setBusy(true);
    try {
      await authApi.resendVerification();
      setSent((count) => count + 1);
      toast({ message: t.resent, tone: "success" });
    } catch (error) {
      toast({ message: errorText(error), tone: "danger" });
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-2 md:gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <bdi dir="ltr" className="text-sm break-all md:text-base">
          {user.email}
        </bdi>
        <StatusPill tone={user.emailVerified ? "success" : demo ? "neutral" : "warn"}>
          {user.emailVerified ? t.verified : t.unverified}
        </StatusPill>
      </div>
      {user.emailVerified ? null : demo ? (
        <p className="text-sm text-muted">{t.demo}</p>
      ) : (
        <>
          <div>
            <Button size="sm" variant="secondary" busy={busy} onClick={() => void resend()}>
              {t.resend}
            </Button>
          </div>
          <Mailbox key={sent} kind="verifyEmail" />
        </>
      )}
    </div>
  );
}
