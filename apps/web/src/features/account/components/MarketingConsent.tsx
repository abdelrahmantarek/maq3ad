"use client";

import { useRef, useState } from "react";
import { useErrorText } from "@/components/ui/error-state";
import { Checkbox } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useMessages } from "@/lib/messages";
import { setSessionUser, useSession, type User } from "@/lib/session";
import { accountApi } from "../api";

/**
 * One press gives or withdraws the consent; there is nothing to save afterwards. A press
 * while the one before is still being stored counts too: a withdrawal is never lost.
 */
export function MarketingConsent({ user }: { user: User }) {
  const t = useMessages("account").marketing;
  const label = useMessages("common").consent.marketing;
  const { demo } = useSession();
  const errorText = useErrorText();
  const [wanted, setWanted] = useState<boolean | null>(null);
  const latest = useRef<boolean | null>(null);
  const checked = wanted ?? user.marketingConsent;

  async function change(next: boolean) {
    const storing = latest.current !== null;
    latest.current = next;
    setWanted(next);
    if (storing) return;
    try {
      let stored: boolean;
      do {
        stored = latest.current;
        setSessionUser((await accountApi.update({ marketingConsent: stored })).user);
      } while (latest.current !== stored);
      toast({ message: stored ? t.turnedOn : t.turnedOff, tone: "success" });
    } catch (error) {
      toast({ message: errorText(error), tone: "danger" });
    }
    latest.current = null;
    setWanted(null);
  }

  return (
    <Checkbox
      name="marketing"
      checked={checked}
      aria-busy={wanted !== null || undefined}
      onChange={(event) => void change(event.target.checked)}
      label={label}
      hint={checked ? (demo ? t.onDemo : t.on) : t.off}
    />
  );
}
