"use client";

import { useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { cx } from "@/lib/cx";

/**
 * A part of a page that waits behind its own row: the row names it, a press opens it in place.
 * With `openFromTablet` that is so on phones only; on wider screens the part is always open under
 * an ordinary heading, on a card of its own.
 */
export function Fold({
  id,
  icon,
  title,
  hint,
  openFromTablet = false,
  className,
  children,
}: {
  /** Also the address of the part within the page. */
  id: string;
  icon: ReactNode;
  title: string;
  hint?: string;
  openFromTablet?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section
      id={id}
      className={cx(openFromTablet && "md:rounded-card md:border md:border-line md:bg-surface md:shadow-raised", className)}
    >
      <h2 className={cx("text-base", openFromTablet && "md:px-6 md:pt-6 md:text-xl")}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={() => setOpen(!open)}
          className={cx(
            "relative flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start press md:min-h-16 md:px-5 md:py-3.5",
            openFromTablet && "md:hidden",
          )}
        >
          <span className="text-accent-text">{icon}</span>
          <span className="grid min-w-0 flex-1">
            <span className="font-bold">{title}</span>
            {hint ? <span className="text-sm font-normal text-muted">{hint}</span> : null}
          </span>
          <ChevronDownIcon
            className={cx("size-4 text-muted transition-transform duration-(--mq-base) md:size-5", open && "rotate-180")}
          />
        </button>
        {openFromTablet ? <span className="max-md:hidden">{title}</span> : null}
      </h2>
      <div
        id={`${id}-body`}
        className={cx(
          "grid-cols-1 gap-3 px-3 pt-1 pb-4 md:gap-4",
          open ? "drop grid" : "hidden",
          openFromTablet ? "md:grid md:px-6 md:pt-3.5 md:pb-6" : "md:px-5 md:pb-5",
        )}
      >
        {children}
      </div>
    </section>
  );
}
