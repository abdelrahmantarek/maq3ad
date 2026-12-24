"use client";

import { useLayoutEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useMessages } from "@/lib/messages";
import { useSession } from "@/lib/session";
import { authApi } from "../api";
import { checkEmail, normalizeEmail } from "../domain/validation";
import { useForm } from "../lib/use-form";
import { AuthAnswer } from "./AuthAnswer";
import { Mailbox } from "./Mailbox";
import { OtherWay } from "./OtherWay";
import { ReturnLink } from "./ReturnLink";

/** The line under the page's title. A demo sends no e-mail, so it must not promise a link. */
export function ForgotLead() {
  const t = useMessages("auth").forgot;
  const { status, demo } = useSession();
  if (status === "loading") return <Skeleton className="mx-auto h-6 max-w-80" />;
  return demo ? t.demo.lead : t.lead;
}

export function ForgotForm() {
  const t = useMessages("auth").forgot;
  const { status, demo } = useSession();
  return (
    <div className="grid grid-cols-1 gap-5 md:gap-6">
      {status === "loading" ? <Skeleton className="h-36 rounded-card" /> : demo ? <StartOver /> : <AskForLink />}
      <OtherWay to="/login">{t.back}</OtherWay>
    </div>
  );
}

function StartOver() {
  const t = useMessages("auth").forgot.demo;
  return (
    <AuthAnswer
      title={t.title}
      action={
        <ReturnLink to="/register" className={buttonClass("primary", "lg")}>
          {t.action}
        </ReturnLink>
      }
    >
      {t.body}
    </AuthAnswer>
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
        <AuthAnswer
          live
          title={t.forgot.sentTitle}
          action={
            <Button variant="secondary" size="lg" onClick={() => setSent(false)}>
              {t.forgot.again}
            </Button>
          }
        >
          {t.forgot.sentBody}
        </AuthAnswer>
        <Mailbox kind="resetPassword" />
      </>
    );
  }
  return (
    <form noValidate onSubmit={form.onSubmit} className="arrive grid gap-3.5 md:gap-4">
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
