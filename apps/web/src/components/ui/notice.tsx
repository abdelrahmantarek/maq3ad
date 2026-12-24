import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

const looks = {
  info: { box: "border-line-strong bg-info-soft", icon: <InfoIcon className="mt-0.5 text-info" /> },
  success: { box: "border-line-strong bg-success-soft", icon: <CheckIcon className="mt-0.5 text-success" /> },
  warn: { box: "border-warn-line bg-warn-soft", icon: <AlertIcon className="mt-0.5 text-warn" /> },
  danger: { box: "border-danger-line bg-danger-soft", icon: <AlertIcon className="mt-0.5 text-danger" /> },
};

/**
 * Something the visitor should know at this point of the page. `live` announces it when it
 * appears in answer to an action; leave it out for text that is there from the start.
 */
export function Notice({
  tone = "info",
  title,
  live = false,
  action,
  className,
  children,
}: {
  tone?: keyof typeof looks;
  title?: ReactNode;
  live?: boolean;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={live ? (tone === "danger" || tone === "warn" ? "alert" : "status") : undefined}
      className={cx("flex items-start gap-2.5 rounded-control border px-3.5 py-2.5 md:gap-3 md:px-4.5 md:py-3.5", live && "drop", looks[tone].box, className)}
    >
      {looks[tone].icon}
      <div className="grid flex-1 gap-1 text-sm">
        {title ? <p className="font-bold">{title}</p> : null}
        {children ? <div className={title ? "text-muted" : undefined}>{children}</div> : null}
        {action ? <div className="mt-2 flex flex-wrap gap-2.5">{action}</div> : null}
      </div>
    </div>
  );
}
