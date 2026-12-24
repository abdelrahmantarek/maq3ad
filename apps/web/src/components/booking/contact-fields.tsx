"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PhoneInput } from "@/components/ui/phone-input";
import { RichText } from "@/components/ui/rich-text";
import type { Dictionary } from "@/i18n";
import { ApiError } from "@/lib/api/problem";
import { getDraft, setDraft, subscribeDraft } from "@/lib/contact-draft";
import { sampleContact } from "@/lib/legal";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { afterPress } from "@/lib/press";
import { localePath } from "@/lib/routes";
import { useSession, type Contact } from "@/lib/session";

type Field = keyof Contact;
type Errors = Partial<Record<Field, string>>;

export type ContactForm = {
  /** Prefix of the fields' ids. */
  id: string;
  value: Contact;
  errors: Errors;
  /** Demo mode: nothing is asked for, and `value` is a sample that belongs to nobody. */
  locked: boolean;
  change: (field: Field, value: string) => void;
  /** Checks one field when the visitor leaves it. */
  check: (field: Field) => void;
  /** The contact to send (phone in E.164), or null after showing and focusing what is wrong. */
  validate: () => Contact | null;
  /** Shows the field errors of a `validation_failed` answer next to their fields. */
  showServerErrors: (error: unknown) => void;
  /** Forgets what was typed; call it once the booking exists. */
  clear: () => void;
};

export function contactProblem(field: Field, value: string, t: Dictionary["common"]["contact"]): string | undefined {
  const text = value.trim();
  if (field === "name") {
    if (!text) return t.nameRequired;
    return text.length < 2 || text.length > 80 ? t.nameLength : undefined;
  }
  if (!text) return t.phoneRequired;
  return normalizePhone(text) ? undefined : t.phoneInvalid;
}

/** The state behind <ContactFields>, shared by both checkouts. */
export function useContactForm(): ContactForm {
  const { demo, user } = useSession();
  const locale = useLocale();
  const t = useMessages("common").contact;
  const draft = useSyncExternalStore(subscribeDraft, getDraft, () => null);
  const [errors, setErrors] = useState<Errors>({});
  const id = useId();

  const value: Contact = demo
    ? sampleContact[locale]
    : (draft ?? { name: user?.name ?? "", phone: user?.phone ? formatPhone(user.phone) : "" });

  return {
    id,
    value,
    errors,
    locked: demo,
    change(field, next) {
      setDraft({ ...value, [field]: next });
      // Once a mistake is shown, it goes away as soon as it is fixed.
      if (errors[field]) setErrors({ ...errors, [field]: contactProblem(field, next, t) });
    },
    check(field) {
      if (demo || !value[field]) return;
      const problem = contactProblem(field, value[field], t);
      // Not under a button that is being pressed: the message would move it away from the click.
      afterPress(() => setErrors((shown) => ({ ...shown, [field]: problem })));
    },
    validate() {
      if (demo) return value;
      const found: Errors = {
        name: contactProblem("name", value.name, t),
        phone: contactProblem("phone", value.phone, t),
      };
      setErrors(found);
      const first = found.name ? "name" : found.phone ? "phone" : null;
      if (first) document.getElementById(`${id}-${first}`)?.focus();
      const phone = normalizePhone(value.phone);
      return found.name || found.phone || !phone ? null : { name: value.name.trim(), phone };
    },
    showServerErrors(error) {
      if (!(error instanceof ApiError)) return;
      const next: Errors = {};
      for (const { field, message } of error.fieldErrors) {
        const name = field.split(".").pop();
        if (name === "name" || name === "phone") next[name] = message;
      }
      if (next.name || next.phone) setErrors(next);
    },
    clear() {
      setDraft(null);
      setErrors({});
    },
  };
}

/**
 * Name and phone for a booking. Pass it the result of `useContactForm()`. In demo mode it says
 * what will happen instead: the server picks the name and the phone, so none are shown here
 * that the booking would then contradict.
 */
export function ContactFields({ form }: { form: ContactForm }) {
  const t = useMessages("common").contact;
  const locale = useLocale();
  const privacy = (
    <Link className="link" href={localePath(locale, "/privacy")} target="_blank">
      {t.privacyLink}
    </Link>
  );
  if (form.locked) {
    return (
      <Notice title={t.demoTitle}>
        <RichText text={t.demoNotice} values={{ privacy }} />
      </Notice>
    );
  }
  return (
    <div className="grid gap-4">
      {/* Two columns only where a whole phone number fits in one. */}
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        <Input
          id={`${form.id}-name`}
          label={t.name}
          name="name"
          autoComplete="name"
          maxLength={80}
          value={form.value.name}
          error={form.errors.name}
          onChange={(event) => form.change("name", event.target.value)}
          onBlur={() => form.check("name")}
        />
        <PhoneInput
          id={`${form.id}-phone`}
          label={t.phone}
          name="phone"
          value={form.value.phone}
          error={form.errors.phone}
          onChange={(value) => form.change("phone", value)}
          onBlur={() => form.check("phone")}
        />
      </div>
      <p className="text-xs text-muted">
        <RichText text={t.privacy} values={{ privacy }} />
      </p>
    </div>
  );
}
