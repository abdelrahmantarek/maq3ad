import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

const forward = ["forward"];
const surface = "rounded-card border border-line bg-surface";

/** A plain surface that groups related content. */
export function Card({
  as: Tag = "div",
  padded = true,
  className,
  ...rest
}: ComponentProps<"div"> & { as?: "div" | "section" | "article" | "li" | "aside"; padded?: boolean }) {
  const Element = Tag as "div";
  return <Element {...rest} className={cx(surface, padded && "p-4 sm:p-5", className)} />;
}

/**
 * A surface that is one link. Put no other link or button inside it. A mouse lifts it off its
 * printed edge (`press-card`), and the page behind it comes in as one deeper into the site. It
 * can be a ticket: put a <TicketCut /> between its parts, and do not clip it.
 */
export function CardLink({
  padded = true,
  className,
  children,
  ...rest
}: ComponentProps<typeof Link> & { padded?: boolean; children: ReactNode }) {
  return (
    <Link
      transitionTypes={forward}
      {...rest}
      className={cx(
        surface,
        "group block press-card",
        padded && "p-4 sm:p-5",
        className,
      )}
    >
      {children}
    </Link>
  );
}
