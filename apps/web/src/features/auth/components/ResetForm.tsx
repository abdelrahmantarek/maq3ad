"use client";

import { useState, type ReactNode } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { refreshSession, useSession } from "@/lib/session";
import { authApi } from "../api";
import { checkNewPassword } from "../domain/validation";
import { useForm } from "../lib/use-form";
import { clearLinkSecret, useForgetAnswer, useLinkSecret, type LinkSecret } from "../lib/use-link-secret";
import { AuthAnswer } from "./AuthAnswer";
import { PasswordInput } from "./PasswordInput";

export function ResetForm() {
  const locale = useLocale();
  const t = useMessages("auth").reset;
  const { status, demo } = useSession();
  const secret = useLinkSecret();
  const [outcome, setOutcome] = useState<"done" | "bad" | null>(null);
  useForgetAnswer(() => setOutcome(null));

  if (outcome === "done") {
    return (
      <Outcome title={t.doneTitle} body={t.doneBody}>
        <LinkButton size="lg" href={localePath(locale, "/login")}>{t.login}</LinkButton>
      </Outcome>
    );
  }
  const bad = secret === null || outcome === "bad";
  if (secret === undefined || (bad && status === "loading")) return <Skeleton className="h-48 rounded-card" />;
  if (secret === null || bad) {
    // A demo sends no e-mail: asking for another link would lead nowhere.
    return demo ? (
      <Outcome title={t.badTitle} body={t.badBodyDemo}>
        <LinkButton size="lg" href={localePath(locale, "/register")}>{t.startOver}</LinkButton>
      </Outcome>
    ) : (
      <Outcome title={t.badTitle} body={t.badBody}>
        <LinkButton size="lg" href={localePath(locale, "/forgot-password")}>{t.request}</LinkButton>
      </Outcome>
    );
  }
  return <NewPassword key={secret.token} secret={secret} onOutcome={setOutcome} />;
}

export function Outcome({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <AuthAnswer live title={title} action={children}>
      {body}
    </AuthAnswer>
  );
}

function NewPassword({ secret, onOutcome }: { secret: LinkSecret; onOutcome: (outcome: "done" | "bad") => void }) {
  const t = useMessages("auth");
  const form = useForm({
    initial: { newPassword: "" },
    checks: { newPassword: ({ newPassword }) => checkNewPassword(newPassword) },
    async submit({ newPassword }) {
      try {
        await authApi.resetPassword({ ...secret, newPassword });
      } catch (error) {
        if (!isApiError(error, "invalid_token")) throw error;
        onOutcome("bad");
        return;
      }
      onOutcome("done");
      clearLinkSecret();
      // Every session of the account is over, the one of this browser included.
      void refreshSession();
    },
  });
  return (
    <form noValidate onSubmit={form.onSubmit} className="arrive grid gap-3.5 md:gap-4">
      <PasswordInput
        {...form.field("newPassword")}
        autoComplete="new-password"
        label={t.fields.newPassword}
        hint={t.fields.passwordHint}
      />
      {form.failure ? (
        <Notice tone="danger" live>
          {form.failure.text}
        </Notice>
      ) : null}
      <Button type="submit" size="lg" block busy={form.busy}>
        {form.busy ? t.reset.submitting : t.reset.submit}
      </Button>
    </form>
  );
}
