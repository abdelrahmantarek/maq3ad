"use client";

import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { User } from "../api";
import { returnTarget } from "./ReturnLink";

/** What a member sees on the sign-in pages: they are in already, and how to go on. */
export function SignedInPanel({ user }: { user: User }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useMessages("auth").signedIn;
  const [before, after = ""] = t.body.split("{email}");
  return (
    <Card className="arrive grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-xl">{t.title}</h2>
        <p className="text-sm text-muted">
          {before}
          <bdi dir="ltr" className="font-bold break-all text-text">
            {user.email}
          </bdi>
          {after}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button onClick={() => router.replace(returnTarget(localePath(locale, "/bookings")))}>{t.continue}</Button>
        <LinkButton variant="secondary" href={localePath(locale, "/account")}>
          {t.account}
        </LinkButton>
      </div>
    </Card>
  );
}
