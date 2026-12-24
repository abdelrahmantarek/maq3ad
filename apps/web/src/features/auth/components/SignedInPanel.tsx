"use client";

import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { User } from "../api";
import { AuthAnswer } from "./AuthAnswer";
import { returnTarget } from "./ReturnLink";

/** What a member sees on the sign-in pages: they are in already, and how to go on. */
export function SignedInPanel({ user }: { user: User }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useMessages("auth").signedIn;
  const [before, after = ""] = t.body.split("{email}");
  return (
    <AuthAnswer
      title={t.title}
      action={
        <>
          <Button size="lg" onClick={() => router.replace(returnTarget(localePath(locale, "/bookings")))}>
            {t.continue}
          </Button>
          <LinkButton size="lg" variant="secondary" href={localePath(locale, "/account")}>
            {t.account}
          </LinkButton>
        </>
      }
    >
      {before}
      <bdi dir="ltr" className="font-bold break-all text-text">
        {user.email}
      </bdi>
      {after}
    </AuthAnswer>
  );
}
