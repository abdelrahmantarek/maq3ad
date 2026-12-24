"use client";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { toast } from "@/components/ui/toast";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { checkNewPassword } from "@/features/auth/domain/validation";
import { useForm } from "@/features/auth/lib/use-form";
import { useFeed } from "@/features/schedule/lib/queries";
import { isApiError } from "@/lib/api";
import { useMessages } from "@/lib/messages";
import { accountApi } from "../api";

export function PasswordForm({ email }: { email: string }) {
  const t = useMessages("account").password;
  const auth = useMessages("auth");
  const feed = useFeed();
  const form = useForm({
    initial: { currentPassword: "", newPassword: "" },
    checks: {
      currentPassword: ({ currentPassword }) => (currentPassword ? null : "required"),
      newPassword: ({ newPassword }) => checkNewPassword(newPassword),
    },
    async submit(values) {
      await accountApi.changePassword(values);
      form.fill({ currentPassword: "", newPassword: "" });
      toast({ message: t.done, tone: "success" });
      // The server ends the calendar link along with the old password.
      feed.reload();
    },
    blame: (error) => (isApiError(error, "invalid_credentials") ? "currentPassword" : null),
  });
  const wrong = isApiError(form.failure?.error, "invalid_credentials");
  const current = form.field("currentPassword");
  return (
    <form noValidate onSubmit={form.onSubmit} className="grid gap-3 md:gap-4">
      <p className="text-sm text-muted">{t.lead}</p>
      {/* Lets password managers know whose password changes. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] items-start gap-3 md:gap-4">
        <PasswordInput
          {...current}
          error={wrong ? t.wrong : current.error}
          autoComplete="current-password"
          label={auth.fields.currentPassword}
        />
        <PasswordInput
          {...form.field("newPassword")}
          autoComplete="new-password"
          label={auth.fields.newPassword}
          hint={auth.fields.passwordHint}
        />
      </div>
      {form.failure && !wrong ? (
        <Notice tone="danger" live>
          {form.failure.text}
        </Notice>
      ) : null}
      <div>
        <Button type="submit" variant="secondary" busy={form.busy}>
          {form.busy ? t.submitting : t.submit}
        </Button>
      </div>
    </form>
  );
}
