"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useErrorText } from "@/components/ui/error-state";
import { LogOutIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { signOut } from "@/features/auth/lib/sign-out";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { ActionPart } from "./parts";

export function SignOut() {
  const router = useRouter();
  const locale = useLocale();
  const t = useMessages("account").logout;
  const menu = useMessages("auth").menu;
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);

  async function leave() {
    setBusy(true);
    try {
      await signOut();
      toast({ message: menu.loggedOut, tone: "success" });
      router.push(localePath(locale));
    } catch (error) {
      toast({ message: errorText(error), tone: "danger" });
    }
    setBusy(false);
  }

  return (
    <ActionPart id="account-logout" title={t.title} body={t.body}>
      <Button size="sm" variant="secondary" icon={<LogOutIcon />} busy={busy} onClick={() => void leave()}>
        {t.action}
      </Button>
    </ActionPart>
  );
}
