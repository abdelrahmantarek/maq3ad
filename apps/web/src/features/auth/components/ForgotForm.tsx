"use client";

import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useMessages } from "@/lib/messages";
import { useSession } from "@/lib/session";
import { authApi } from "../api";
import { checkEmail, normalizeEmail } from "../domain/validation";
import { useForm } from "../lib/use-form";
import { Mailbox } from "./Mailbox";
import { ReturnLink } from "./ReturnLink";

export function ForgotForm() {
  const t = useMessages("auth");
  const { demo } = useSession();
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

  return (
    <div className="grid grid-cols-1 gap-6">
      {sent ? (
        <>
          {/* The same words whether or not the address has an account. */}
          <Card className="grid gap-3">
            <div role="status" className="grid gap-2">
              <h2 className="text-xl">{t.forgot.sentTitle}</h2>
              <p className="text-muted">{t.forgot.sentBody}</p>
              {demo ? <p className="text-sm text-warn">{t.demo.noMail}</p> : null}
            </div>
            <div>
              <Button variant="secondary" onClick={() => setSent(false)}>
                {t.forgot.again}
              </Button>
            </div>
          </Card>
          <Mailbox kind="resetPassword" />
        </>
      ) : (
        <form noValidate onSubmit={form.onSubmit} className="grid gap-4">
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
      )}
      <p className="border-t border-line-soft pt-5 text-sm">
        <ReturnLink to="/login" className="link relative after:absolute after:-inset-3">
          {t.forgot.back}
        </ReturnLink>
      </p>
    </div>
  );
}
