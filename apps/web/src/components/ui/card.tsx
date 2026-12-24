import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

const forward = ["forward"];
const surface = "rounded-card border border-line-soft bg-surface";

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
 * A surface that is one link. Put no other link or button inside it. A mouse lights it
 * (`data-spot`), and the page behind it comes in as one deeper into the site.
 */
export function CardLink({
  padded = true,
  className,
  children,
  ...rest
}: ComponentProps<typeof Link> & { padded?: boolean; children: ReactNode }) {
  return (
    <Link
      data-spot=""
      transitionTypes={forward}
      {...rest}
      className={cx(
        surface,
        "group block press-card hover:border-accent-line hover:bg-surface-2",
        padded && "p-4 sm:p-5",
        className,
      )}
    >
      {children}
    </Link>
  );
}
