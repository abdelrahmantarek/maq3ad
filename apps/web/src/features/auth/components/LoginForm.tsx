"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { toast } from "@/components/ui/toast";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { setSessionUser, useSession } from "@/lib/session";
import { authApi } from "../api";
import { checkEmail, normalizeEmail } from "../domain/validation";
import { useForm } from "../lib/use-form";
import { PasswordInput } from "./PasswordInput";
import { ReturnLink, returnTarget } from "./ReturnLink";
import { SignedInPanel } from "./SignedInPanel";

export function LoginForm() {
  const router = useRouter();
  const locale = useLocale();
  const t = useMessages("auth");
  const { user, demo } = useSession();
  const [leaving, setLeaving] = useState(false);
  useLayoutEffect(() => () => setLeaving(false), []);

  const form = useForm({
    initial: { email: "", password: "" },
    checks: {
      email: ({ email }) => checkEmail(email),
      password: ({ password }) => (password ? null : "required"),
    },
    async submit({ email, password }) {
      const answer = await authApi.login({ email: normalizeEmail(email), password });
      setLeaving(true);
      setSessionUser(answer.user);
      toast({ message: t.login.done, tone: "success" });
      router.replace(returnTarget(localePath(locale, "/bookings")));
      return "stay";
    },
  });

  if (user?.kind === "member" && !leaving) return <SignedInPanel user={user} />;
  return (
    <div className="grid grid-cols-1 gap-6">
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
        <PasswordInput {...form.field("password")} autoComplete="current-password" label={t.fields.password} />
        <p className="text-sm">
          <ReturnLink to="/forgot-password" className="link relative after:absolute after:-inset-3">
            {t.login.forgot}
          </ReturnLink>
        </p>
        {form.failure ? (
          <Notice tone="danger" live>
            {form.failure.text}
          </Notice>
        ) : null}
        <Button type="submit" size="lg" block busy={form.busy}>
          {form.busy ? t.login.submitting : t.login.submit}
        </Button>
        {user?.kind === "guest" ? <p className="text-sm text-muted">{t.login.guestNote}</p> : null}
      </form>
      <p className="border-t border-line-soft pt-5 text-sm">
        {t.login.noAccount}{" "}
        <ReturnLink to="/register" className="link relative after:absolute after:-inset-3">
          {t.login.register}
        </ReturnLink>
      </p>
      {demo ? <p className="text-xs text-muted">{t.demo.body}</p> : null}
    </div>
  );
}
