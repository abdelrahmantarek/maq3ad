import type { ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";

/**
 * In the header of a page (inside a `relative` box): the way to its sister page. A phone shows
 * a round button beside the title, so that it takes no row of its own; from tablets up it has
 * its words.
 */
export function OtherPage({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  return (
    <LinkButton
      href={href}
      icon={icon}
      variant="secondary"
      className="max-md:absolute! max-md:end-0 max-md:top-0 max-md:size-9 max-md:border max-md:border-line max-md:p-0 max-md:shadow-raised"
    >
      <span className="max-md:sr-only">{children}</span>
    </LinkButton>
  );
}
