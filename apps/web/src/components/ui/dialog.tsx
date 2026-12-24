"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { useMessages } from "@/lib/messages";
import { IconButton } from "./button";
import { CloseIcon } from "./icons";

export type DialogProps = {
  open: boolean;
  /** Called for every way out: the close button, Escape, the back gesture, a press outside. */
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons, kept in view under the scrolling content. The main action comes first. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /**
   * On wide screens: a window in the centre, or a panel along the end edge that leaves the
   * page visible beside it. On phones both are a sheet that rises from the bottom.
   */
  placement?: "center" | "side";
  /** false: only a button inside closes it (while a request is running, for example). */
  dismissible?: boolean;
};

const widths = { sm: "md:max-w-[26rem]", md: "md:max-w-[34rem]", lg: "md:max-w-[46rem]" };

/**
 * The site's one dialog, built on <dialog>: the browser keeps focus inside, returns it to
 * where it was and blocks the page behind.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  placement = "center",
  dismissible = true,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const mounted = useRef(false);
  const pressedOutside = useRef(false);
  const id = useId();
  const t = useMessages("common").actions;
  const notifyClose = useEffectEvent(onClose);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Leaving the page hides it but keeps its state; a dialog must not be open on return.
  useLayoutEffect(() => {
    const dialog = ref.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!dialog?.open) return;
      dialog.close();
      queueMicrotask(() => {
        if (!mounted.current) notifyClose();
        else dialog.showModal();
      });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      data-placement={placement}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onClose={() => {
        if (mounted.current && open) onClose();
      }}
      onCancel={(event) => {
        if (event.target === event.currentTarget && !dismissible) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // Only a press that starts and ends on the backdrop: dragging out of a field is not one.
        if (dismissible && pressedOutside.current && event.target === event.currentTarget) onClose();
      }}
      className={cx(
        "mq-dialog m-0 mt-auto max-h-[88dvh] [--mq-behind:var(--mq-surface)] w-full max-w-full overflow-hidden bg-transparent p-0 text-text",
        placement === "center"
          ? cx("md:m-auto md:max-h-[84dvh] md:pb-1", widths[size])
          : "md:my-0 md:ms-auto md:me-0 md:h-dvh md:max-h-dvh md:max-w-[27rem]",
      )}
    >
      <div
        className={cx(
          "flex max-h-[inherit] flex-col rounded-t-sheet border border-b-0 border-line-strong bg-surface",
          placement === "center"
            ? "md:max-h-[calc(84dvh-0.25rem)] md:rounded-card md:border-b md:shadow-overlay"
            : "md:h-full md:rounded-none md:border-y-0 md:border-e-0",
        )}
      >
        <header className="flex items-start gap-3 ps-4 pe-1.5 pt-1.5 pb-1 md:ps-6 md:pe-2.5 md:pt-2.5">
          <div className="grid flex-1 gap-1 pt-2">
            <h2 id={`${id}-title`} className="text-xl">
              {title}
            </h2>
            {description ? (
              <p id={`${id}-description`} className="text-sm text-muted">
                {description}
              </p>
            ) : null}
          </div>
          {dismissible ? <IconButton label={t.close} icon={<CloseIcon />} onClick={onClose} /> : null}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 md:px-6">{children}</div>
        {footer ? (
          <footer className="flex flex-col gap-2.5 border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row-reverse sm:justify-start md:px-6 md:pt-4">
            {footer}
          </footer>
        ) : (
          <div className="pb-[max(0.75rem,env(safe-area-inset-bottom))]" />
        )}
      </div>
    </dialog>
  );
}
