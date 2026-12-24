"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { millis } from "@/components/motion/play";
import { cx } from "@/lib/cx";
import { useMessages } from "@/lib/messages";
import { IconButton } from "./button";
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from "./icons";
import { dismissToast, removeToast, toastStore, type Toast } from "./toast-store";

export { dismissToast, toast, type ToastInput } from "./toast-store";

const none: readonly Toast[] = [];

/** Mounted once by the root layout. Everything else calls `toast()`. */
export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get, () => none);
  const t = useMessages("common").ui;
  return (
    <section
      aria-label={t.notifications}
      className="above-nav pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2 px-4 pb-4 md:items-start md:px-8 md:pb-8"
    >
      {/* Both live regions exist from the start, or the first message would not be read. */}
      <div role="status" aria-live="polite" className="contents">
        {toasts
          .filter((item) => item.tone !== "danger")
          .map((item) => (
            <ToastCard key={item.id} toast={item} dismissLabel={t.dismiss} />
          ))}
      </div>
      <div role="alert" className="contents">
        {toasts
          .filter((item) => item.tone === "danger")
          .map((item) => (
            <ToastCard key={item.id} toast={item} dismissLabel={t.dismiss} />
          ))}
      </div>
    </section>
  );
}

const marks = {
  neutral: <InfoIcon className="size-5" />,
  info: <InfoIcon className="size-5" />,
  success: <CheckIcon className="size-5" />,
  danger: <AlertIcon className="size-5" />,
};

function ToastCard({ toast, dismissLabel }: { toast: Toast; dismissLabel: string }) {
  const [paused, setPaused] = useState(false);
  const duration = toast.duration ?? (toast.action || toast.tone === "danger" ? 9000 : 5000);

  useEffect(() => {
    if (toast.leaving) {
      // By the clock, not by the end of the animation: a hidden tab does not play one.
      const timer = setTimeout(() => removeToast(toast.id), millis("--mq-fast"));
      return () => clearTimeout(timer);
    }
    if (paused || duration === 0) return;
    const timer = setTimeout(() => dismissToast(toast.id), duration);
    return () => clearTimeout(timer);
  }, [paused, duration, toast.id, toast.leaving]);

  return (
    <div
      data-leaving={toast.leaving ? "" : undefined}
      inert={toast.leaving}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cx(
        "mq-toast on-green pointer-events-auto flex w-full max-w-104 items-center gap-3 rounded-control py-0.5 ps-4 pe-0.5",
        toast.tone === "danger" && "bg-danger-solid",
      )}
    >
      {marks[toast.tone ?? "neutral"]}
      <p className="flex-1 py-1.5 text-sm">{toast.message}</p>
      {toast.action ? (
        <button
          type="button"
          className="min-h-11 rounded-control px-3 text-sm font-bold underline underline-offset-4 press"
          onClick={() => {
            toast.action?.onAction();
            dismissToast(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      ) : null}
      <IconButton
        variant="on-green"
        className={cx(toast.tone === "danger" && "hover:bg-danger-press")}
        label={dismissLabel} icon={<CloseIcon className="size-4" />} onClick={() => dismissToast(toast.id)} />
    </div>
  );
}
