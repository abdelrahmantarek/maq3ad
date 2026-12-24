"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { ConsentCheckbox, useConsentForm } from "@/components/booking/consent-checkbox";
import { Button } from "@/components/ui/button";
import { Checkbox, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PhoneInput } from "@/components/ui/phone-input";
import { toast } from "@/components/ui/toast";
import { isApiError } from "@/lib/api";
import { sampleContact } from "@/lib/legal";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import { setSessionUser, useSession } from "@/lib/session";
import { authApi } from "../api";
import { sampleCredentials } from "../domain/sample";
import {
  checkEmail,
  checkName,
  checkNewPassword,
  checkOptionalPhone,
  cleanText,
  limits,
  normalizeEmail,
} from "../domain/validation";
import { useForm } from "../lib/use-form";
import { PasswordInput } from "./PasswordInput";
import { ReturnLink, returnTarget } from "./ReturnLink";
import { SignedInPanel } from "./SignedInPanel";

export function RegisterForm() {
  const router = useRouter();
  const locale = useLocale();
  const t = useMessages("auth");
  const common = useMessages("common");
  const { user, demo } = useSession();
  const consent = useConsentForm();
  const { setTerms, setTransfer } = consent;
  const [marketing, setMarketing] = useState(false);
  const [filled, setFilled] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const sample = sampleContact[locale];

  useLayoutEffect(
    () => () => {
      setTerms(false);
      setTransfer(false);
      setMarketing(false);
      setFilled(false);
      setLeaving(false);
    },
    [setTerms, setTransfer],
  );

  const form = useForm({
    initial: { name: "", email: "", password: "", phone: "" },
    checks: {
      // In a demo the name and phone are given, and whatever is sent the server stores the sample.
      name: ({ name }) => (demo ? null : checkName(name)),
      email: ({ email }) => checkEmail(email, { demo }),
      password: ({ password }) => checkNewPassword(password),
      phone: ({ phone }) => (demo ? null : checkOptionalPhone(phone)),
    },
    alsoCheck: () => consent.validate() !== null,
    async submit(values) {
      const acceptance = consent.validate();
      if (!acceptance) return;
      const phone = demo ? sample.phone : normalizePhone(values.phone);
      try {
        const answer = await authApi.register({
          name: demo ? sample.name : cleanText(values.name),
          email: normalizeEmail(values.email),
          password: values.password,
          ...(phone ? { phone } : {}),
          locale,
          acceptance,
          marketingConsent: marketing,
        });
        setLeaving(true);
        setSessionUser(answer.user);
      } catch (error) {
        if (consent.handleError(error)) return;
        throw error;
      }
      toast({ message: t.register.done, tone: "success" });
      router.replace(returnTarget(localePath(locale, "/account")));
      return "stay";
    },
  });

  if (user?.kind === "member" && !leaving) return <SignedInPanel user={user} />;
  const taken = isApiError(form.failure?.error, "email_taken");
  const phone = form.field("phone");
  return (
    <div className="grid grid-cols-1 gap-6">
      {demo ? (
        <Notice
          tone="warn"
          title={t.demo.title}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                form.fill(sampleCredentials());
                setFilled(true);
              }}
            >
              {t.demo.fill}
            </Button>
          }
        >
          {t.demo.body}
          <span role="status">{filled ? ` ${t.demo.filled}` : ""}</span>
        </Notice>
      ) : null}
      <form noValidate onSubmit={form.onSubmit} className="grid gap-4">
        <Input
          {...form.field("name")}
          {...(demo ? { value: sample.name, readOnly: true, locked: true, hint: t.demo.locked } : {})}
          autoComplete="name"
          maxLength={limits.name}
          label={t.fields.name}
        />
        <Input
          {...form.field("email")}
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          dir="ltr"
          maxLength={limits.email}
          label={t.fields.email}
          placeholder={t.fields.emailPlaceholder}
        />
        <PasswordInput
          {...form.field("password")}
          shown={filled}
          autoComplete="new-password"
          label={t.fields.password}
          hint={demo ? `${t.fields.passwordHint} ${t.demo.passwordWarning}` : t.fields.passwordHint}
        />
        {demo ? (
          <Input
            {...phone}
            value={formatPhone(sample.phone)}
            type="tel"
            dir="ltr"
            optional
            readOnly
            locked
            label={t.fields.phone}
          />
        ) : (
          <PhoneInput
            id={phone.id}
            name={phone.name}
            value={phone.value}
            error={phone.error}
            onChange={(value) => phone.onChange({ target: { value } })}
            onBlur={phone.onBlur}
            optional
            label={t.fields.phone}
          />
        )}
        <div className="grid gap-1 border-t border-line-soft pt-3">
          <ConsentCheckbox form={consent} />
          <Checkbox
            name="marketing"
            checked={marketing}
            onChange={(event) => setMarketing(event.target.checked)}
            label={
              <>
                {common.consent.marketing} <span className="text-subtle">({common.ui.optional})</span>
              </>
            }
          />
        </div>
        {form.failure ? (
          <Notice
            tone="danger"
            live
            action={
              taken ? (
                <>
                  <ReturnLink to="/login" className="link inline-flex min-h-11 items-center">
                    {t.register.login}
                  </ReturnLink>
                  {demo ? null : (
                    <ReturnLink to="/forgot-password" className="link inline-flex min-h-11 items-center">
                      {t.login.forgot}
                    </ReturnLink>
                  )}
                </>
              ) : undefined
            }
          >
            {taken ? (demo ? t.errors.emailTakenDemo : t.errors.emailTaken) : form.failure.text}
          </Notice>
        ) : null}
        <Button type="submit" size="lg" block busy={form.busy}>
          {form.busy ? t.register.submitting : t.register.submit}
        </Button>
        {user?.kind === "guest" ? <p className="text-sm text-muted">{t.register.guestNote}</p> : null}
      </form>
      <p className="border-t border-line-soft pt-5 text-sm">
        {t.register.haveAccount}{" "}
        <ReturnLink to="/login" className="link relative after:absolute after:-inset-3">
          {t.register.login}
        </ReturnLink>
      </p>
    </div>
  );
}
