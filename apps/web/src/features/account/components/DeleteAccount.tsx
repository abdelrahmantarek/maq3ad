"use client";

import { useState } from "react";
import { usePresence } from "@/components/motion/use-motion";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { TrashIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { forgetVisitor } from "@/features/auth/lib/forget-visitor";
import { useForm } from "@/features/auth/lib/use-form";
import { KindIcon } from "@/features/schedule/components/item-parts";
import { PLACE_TIME_ZONE } from "@/features/schedule/domain/dates";
import { pick } from "@/i18n";
import { isApiError } from "@/lib/api";
import { useLocale, useMessages } from "@/lib/messages";
import { useSession } from "@/lib/session";
import { accountApi, type DeletionPreview } from "../api";

type Preview = { data?: DeletionPreview; error?: unknown };

/**
 * Deleting is as easy as registering was: one dialog that lists what will be cancelled and
 * refunded, one confirmation, done. The person never has to write to anyone.
 */
export function DeleteAccount({ member, onDeleted }: { member: boolean; onDeleted: () => void }) {
  const t = useMessages("account").remove;
  const [open, setOpen] = useState(false);
  // Gone as soon as it has left the screen, so a password never waits in a closed dialog.
  const present = usePresence(open);
  const [preview, setPreview] = useState<Preview>({});

  async function load() {
    setPreview({});
    try {
      setPreview({ data: await accountApi.deletionPreview() });
    } catch (error) {
      setPreview({ error });
    }
  }

  return (
    <>
      <p className="text-sm text-muted">{t.body}</p>
      <div>
        <Button
          variant="danger"
          icon={<TrashIcon />}
          aria-haspopup="dialog"
          onClick={() => {
            setOpen(true);
            void load();
          }}
        >
          {member ? t.action : t.actionGuest}
        </Button>
      </div>
      {present ? (
        <DeleteDialog
          open={open}
          member={member}
          preview={preview}
          onRetry={() => void load()}
          onClose={() => setOpen(false)}
          onDeleted={onDeleted}
        />
      ) : null}
    </>
  );
}

function DeleteDialog({
  open,
  member,
  preview,
  onRetry,
  onClose,
  onDeleted,
}: {
  open: boolean;
  member: boolean;
  preview: Preview;
  onRetry: () => void;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useMessages("account").remove;
  const { demo } = useSession();
  const form = useForm({
    initial: { password: "" },
    checks: { password: ({ password }) => (member && !password ? "required" : null) },
    async submit({ password }) {
      await accountApi.deleteAccount(member ? { password } : {});
      onDeleted();
      forgetVisitor();
      return "stay";
    },
    blame: (error) => (isApiError(error, "invalid_credentials") ? "password" : null),
  });
  const wrong = isApiError(form.failure?.error, "invalid_credentials");
  const password = form.field("password");
  const wrongText = useMessages("account").password.wrong;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!form.busy}
      title={member ? t.dialogTitle : t.dialogTitleGuest}
      footer={
        <>
          <Button variant="danger" busy={form.busy} disabled={!preview.data} onClick={form.onSubmit}>
            {form.busy ? t.confirming : t.confirm}
          </Button>
          <Button variant="secondary" disabled={form.busy} onClick={onClose}>
            {t.keep}
          </Button>
        </>
      }
    >
      {preview.error !== undefined ? (
        <ErrorState error={preview.error} onRetry={onRetry} />
      ) : !preview.data ? (
        <LoadingRegion label={t.loading} className="grid gap-3">
          <Skeleton className="h-6 w-52" />
          <Skeleton turn={1} className="h-20 rounded-control" />
          <Skeleton turn={2} className="h-20 rounded-control" />
        </LoadingRegion>
      ) : (
        <form noValidate onSubmit={form.onSubmit} className="arrive grid gap-5">
          <Cancellations preview={preview.data} demo={demo} />
          <section className="grid gap-1">
            <h3 className="text-base">{t.erasedTitle}</h3>
            <p className="text-sm text-muted">{t.erased}</p>
          </section>
          <section className="grid gap-1">
            <h3 className="text-base">{t.keptTitle}</h3>
            <p className="text-sm text-muted">{t.kept}</p>
          </section>
          {member ? (
            <PasswordInput
              {...password}
              error={wrong ? wrongText : password.error}
              autoComplete="current-password"
              label={t.password}
            />
          ) : null}
          {form.failure && !wrong ? (
            <Notice tone="danger" title={t.failed} live>
              {form.failure.text}
            </Notice>
          ) : null}
        </form>
      )}
    </Dialog>
  );
}

function Cancellations({ preview, demo }: { preview: DeletionPreview; demo: boolean }) {
  const locale = useLocale();
  const t = useMessages("account").remove;
  if (preview.items.length === 0) return <p>{t.none}</p>;
  const [before, after = ""] = t.refund.split("{amount}");
  return (
    <section className="grid gap-3">
      <h3 className="text-base">{t.cancelsTitle}</h3>
      <ul className="grid gap-2">
        {preview.items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 rounded-control border border-line-soft bg-surface-2 p-3">
            <KindIcon kind={item.kind} className={item.kind === "match" ? "mt-0.5 text-accent-text" : "mt-0.5 text-pitch-text"} />
            <div className="grid flex-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto]">
              <p className="font-bold">{pick(item.title, locale)}</p>
              <p className="text-sm font-bold sm:text-end">
                {item.refundMinor > 0 ? (
                  <>
                    {before}
                    <Price minor={item.refundMinor} currency={preview.currency} locale={locale} />
                    {after}
                  </>
                ) : (
                  <span className="text-warn">{t.noRefund}</span>
                )}
              </p>
              <p className="text-sm text-muted">
                <DateTime iso={item.startsAt} timeZone={PLACE_TIME_ZONE} locale={locale} format="dateTime" />
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap justify-between gap-3 font-bold">
        <span>{t.total}</span>
        <Price minor={preview.totalRefundMinor} currency={preview.currency} locale={locale} />
      </p>
      {preview.items.some((item) => item.refundMinor === 0) ? (
        <p className="text-xs text-muted">{t.noRefundHint}</p>
      ) : null}
      {demo ? <p className="text-xs text-warn">{t.demo}</p> : null}
    </section>
  );
}
