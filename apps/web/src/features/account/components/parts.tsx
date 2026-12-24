import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** From tablets up every part of the account is a card; a phone has them as rows of one list. */
export const partList =
  "grid grid-cols-1 max-md:divide-y max-md:divide-line-soft max-md:rounded-card max-md:border max-md:border-line " +
  "max-md:bg-surface max-md:shadow-raised md:gap-5";

const part = "px-3 py-3 md:rounded-card md:border md:border-line md:bg-surface md:p-6 md:shadow-raised";

/** A part that is always open. On a phone its heading is only read out, where the content says it anyway. */
export function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className={cx(part, "grid grid-cols-1 gap-3 md:gap-4")}>
      <h2 className="text-xl max-md:sr-only">{title}</h2>
      {children}
    </section>
  );
}

/** A part that is one button: what it does at the start, the button at the end. */
export function ActionPart({ id, title, body, children }: { id: string; title: string; body: string; children: ReactNode }) {
  return (
    <section id={id} className={cx(part, "flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5")}>
      <div className="grid min-w-0 flex-1 basis-32 gap-0.5 md:gap-1.5">
        <h2 className="text-base md:text-xl">{title}</h2>
        <p className="text-sm text-muted">{body}</p>
      </div>
      {children}
    </section>
  );
}
