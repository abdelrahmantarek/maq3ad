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
  const demoText = useMessages("auth").demo;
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
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <bdi dir="ltr" className="font-bold break-all">
          {user.email}
        </bdi>
        <StatusPill tone={user.emailVerified ? "success" : "warn"}>
          {user.emailVerified ? t.verified : t.unverified}
        </StatusPill>
      </div>
      {user.emailVerified ? null : (
        <>
          <div>
            <Button variant="secondary" busy={busy} onClick={() => void resend()}>
              {t.resend}
            </Button>
          </div>
          {demo ? <p className="text-sm text-muted">{demoText.noMail}</p> : null}
          <Mailbox key={sent} kind="verifyEmail" />
        </>
      )}
    </div>
  );
}
