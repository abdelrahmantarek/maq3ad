"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PhoneInput } from "@/components/ui/phone-input";
import { toast } from "@/components/ui/toast";
import { checkName, checkOptionalPhone, cleanText, limits } from "@/features/auth/domain/validation";
import { useForm } from "@/features/auth/lib/use-form";
import { isLocale } from "@/i18n/config";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { localeCookie, swapLocale } from "@/lib/routes";
import { setSessionUser, useSession, type User } from "@/lib/session";
import { accountApi } from "../api";
import { profileChanges } from "../domain/changes";

const oneYear = 60 * 60 * 24 * 365;

export function DetailsForm({ user }: { user: User }) {
  const pageLocale = useLocale();
  const pathname = usePathname();
  const t = useMessages("account").details;
  const { fields, demo: demoText } = useMessages("auth");
  const { demo } = useSession();
  const [unchanged, setUnchanged] = useState(false);

  const form = useForm({
    initial: { name: user.name ?? "", phone: user.phone ? formatPhone(user.phone) : "", locale: user.locale as string },
    checks: {
      name: ({ name }) => (demo ? null : checkName(name)),
      phone: ({ phone }) => (demo ? null : checkOptionalPhone(phone)),
      locale: () => null,
    },
    async submit({ name, phone, locale }) {
      const patch = profileChanges(user, {
        name: demo ? (user.name ?? "") : cleanText(name),
        phone: demo ? user.phone : normalizePhone(phone),
        locale: isLocale(locale) ? locale : user.locale,
      });
      setUnchanged(patch === null);
      if (!patch) return;
      const answer = await accountApi.update(patch);
      setSessionUser(answer.user);
      if (patch.locale && patch.locale !== pageLocale) {
        // A full load, as with the switch in the header: language, direction and fonts change together.
        document.cookie = `${localeCookie}=${patch.locale}; path=/; max-age=${oneYear}; samesite=lax`;
        window.location.assign(swapLocale(pathname, patch.locale));
        return "stay";
      }
      toast({ message: t.saved, tone: "success" });
    },
  });

  const phone = form.field("phone");
  return (
    <form noValidate onSubmit={form.onSubmit} className="grid gap-3 md:gap-4">
      <p className="text-sm text-muted">{t.lead}</p>
      {/* Two columns only where a whole phone number fits in one. */}
      <div className="grid gap-3 md:gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        <Input
          {...form.field("name")}
          autoComplete="name"
          maxLength={limits.name}
          readOnly={demo}
          locked={demo}
          hint={demo ? demoText.locked : undefined}
          label={fields.name}
        />
        {demo ? (
          <Input {...phone} type="tel" dir="ltr" optional readOnly locked label={fields.phone} />
        ) : (
          <PhoneInput
            id={phone.id}
            name={phone.name}
            value={phone.value}
            error={phone.error}
            onChange={(value) => phone.onChange({ target: { value } })}
            onBlur={phone.onBlur}
            optional
            label={fields.phone}
          />
        )}
      </div>
      <Select {...form.field("locale")} label={t.locale} hint={t.localeHint}>
        <option value="ar" lang="ar">
          {t.ar}
        </option>
        <option value="en" lang="en">
          {t.en}
        </option>
      </Select>
      {form.failure ? (
        <Notice tone="danger" live>
          {form.failure.text}
        </Notice>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" busy={form.busy}>
          {form.busy ? t.saving : t.save}
        </Button>
        <p role="status" className="text-sm text-muted">
          {unchanged ? t.noChange : ""}
        </p>
      </div>
    </form>
  );
}
