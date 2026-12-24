"use client";

import { useLayoutEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useMessages } from "@/lib/messages";
import { useSession } from "@/lib/session";
import { authApi } from "../api";
import { checkEmail, normalizeEmail } from "../domain/validation";
import { useForm } from "../lib/use-form";
import { Mailbox } from "./Mailbox";
import { ReturnLink } from "./ReturnLink";

/** The line under the page's title. A demo sends no e-mail, so it must not promise a link. */
export function ForgotLead() {
  const t = useMessages("auth").forgot;
  const { status, demo } = useSession();
  if (status === "loading") return <Skeleton className="h-6 max-w-80" />;
  return demo ? t.demo.lead : t.lead;
}

export function ForgotForm() {
  const t = useMessages("auth").forgot;
  const { status, demo } = useSession();
  return (
    <div className="grid grid-cols-1 gap-6">
      {status === "loading" ? <Skeleton className="h-36 rounded-card" /> : demo ? <StartOver /> : <AskForLink />}
      <p className="border-t border-line-soft pt-5 text-sm">
        <ReturnLink to="/login" className="link relative after:absolute after:-inset-3">
          {t.back}
        </ReturnLink>
      </p>
    </div>
  );
}

function StartOver() {
  const t = useMessages("auth").forgot.demo;
  return (
    <Card className="arrive grid gap-4">
      <div className="grid gap-2">
        <h2 className="text-xl">{t.title}</h2>
        <p className="text-muted">{t.body}</p>
      </div>
      <div>
        <ReturnLink to="/register" className={buttonClass()}>
          {t.action}
        </ReturnLink>
      </div>
    </Card>
  );
}

function AskForLink() {
  const t = useMessages("auth");
  const [sent, setSent] = useState(false);
  useLayoutEffect(() => () => setSent(false), []);
  const form = useForm({
    initial: { email: "" },
    checks: { email: ({ email }) => checkEmail(email) },
    async submit({ email }) {
      await authApi.forgotPassword(normalizeEmail(email));
      setSent(true);
    },
  });

  if (sent) {
    return (
      <>
        {/* The same words whether or not the address has an account. */}
        <Card className="arrive grid gap-3">
          <div role="status" className="grid gap-2">
            <h2 className="text-xl">{t.forgot.sentTitle}</h2>
            <p className="text-muted">{t.forgot.sentBody}</p>
          </div>
          <div>
            <Button variant="secondary" onClick={() => setSent(false)}>
              {t.forgot.again}
            </Button>
          </div>
        </Card>
        <Mailbox kind="resetPassword" />
      </>
    );
  }
  return (
    <form noValidate onSubmit={form.onSubmit} className="arrive grid gap-4">
      <Input
        {...form.field("email")}
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        dir="ltr"
        label={t.fields.email}
        placeholder={t.fields.emailPlaceholder}
      />
      {form.failure ? (
        <Notice tone="danger" live>
          {form.failure.text}
        </Notice>
      ) : null}
      <Button type="submit" size="lg" block busy={form.busy}>
        {form.busy ? t.forgot.submitting : t.forgot.submit}
      </Button>
    </form>
  );
}
