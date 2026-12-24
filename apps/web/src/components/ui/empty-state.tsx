import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Nothing here yet: say what would be here and offer the way to get it. */
export function EmptyState({
  icon,
  title,
  children,
  action,
  headingLevel = 2,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  /** A LinkButton or Button, or two. */
  action?: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div
      className={cx(
        "arrive grid content-center justify-items-center gap-2 rounded-card border border-dashed border-line-control bg-card px-4 py-7 text-center md:gap-3 md:px-5 md:py-14",
        className,
      )}
    >
      {icon ? (
        <span className="mb-1 text-subtle [&_svg]:size-10 md:[&_svg]:size-12 [&_svg]:stroke-[1.25]">{icon}</span>
      ) : null}
      <Heading className="text-xl">{title}</Heading>
      {children ? <div className="max-w-prose text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  );
}
