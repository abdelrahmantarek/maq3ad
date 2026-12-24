import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowStartIcon } from "@/components/ui/icons";

/** The way to the page above, over the title. A phone has it in its top bar instead (components/shell/page-bar.tsx). */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      transitionTypes={["back"]}
      className="hidden min-h-11 md:inline-flex items-center gap-2 justify-self-start text-sm font-bold text-accent-text hover:underline"
    >
      <ArrowStartIcon className="size-4" />
      {children}
    </Link>
  );
}
