"use client";

import { useState } from "react";
import { useErrorText } from "@/components/ui/error-state";
import { Checkbox } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useMessages } from "@/lib/messages";
import { setSessionUser, type User } from "@/lib/session";
import { accountApi } from "../api";

/** One press gives or withdraws the consent; there is nothing to save afterwards. */
export function MarketingConsent({ user }: { user: User }) {
  const t = useMessages("account").marketing;
  const label = useMessages("common").consent.marketing;
  const errorText = useErrorText();
  const [wanted, setWanted] = useState<boolean | null>(null);
  const checked = wanted ?? user.marketingConsent;

  async function change(marketingConsent: boolean) {
    if (wanted !== null) return;
    setWanted(marketingConsent);
    try {
      setSessionUser((await accountApi.update({ marketingConsent })).user);
      toast({ message: marketingConsent ? t.turnedOn : t.turnedOff, tone: "success" });
    } catch (error) {
      toast({ message: errorText(error), tone: "danger" });
    }
    setWanted(null);
  }

  return (
    <Checkbox
      name="marketing"
      checked={checked}
      aria-busy={wanted !== null || undefined}
      onChange={(event) => void change(event.target.checked)}
      label={label}
      hint={checked ? t.on : t.off}
    />
  );
}
