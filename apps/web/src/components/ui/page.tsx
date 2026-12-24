import type { CSSProperties, ReactNode } from "react";
import { PlayOnce } from "@/components/motion/play-once";
import { cx } from "@/lib/cx";
import { ImmersiveMark } from "./immersive-mark";
import { PageTransition } from "./page-transition";
import { Words } from "./words";

/**
 * Every route renders exactly one <Page>: it is the <main> landmark the skip link jumps to,
 * the centred column, and the soft transition between pages.
 */
export function Page({
  width = "shell",
  immersive = false,
  className,
  children,
}: {
  /** shell: the site's full column. prose: reading. narrow: one form. bleed: edge to edge. */
  width?: "shell" | "prose" | "narrow" | "bleed";
  /** For the 3D seat picker: hides the footer, the bottom bar and the demo strip (its badge stays). */
  immersive?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <PageTransition>
      <main
        id="main"
        tabIndex={-1}
        data-immersive={immersive ? "" : undefined}
        className={cx(
          "w-full flex-1 outline-none",
          width !== "bleed" && "shell pt-5 pb-12 md:pt-10 md:pb-24",
          width === "prose" && "[&>*]:mx-auto [&>*]:max-w-prose",
          width === "narrow" && "[&>*]:mx-auto [&>*]:max-w-narrow",
          className,
        )}
      >
        {children}
        {immersive ? <ImmersiveMark /> : null}
        <PlayOnce />
      </main>
    </PageTransition>
  );
}

/** The page's only <h1>, what it is about in a sentence, and its main action. */
export function PageHeader({
  title,
  intro,
  action,
  back,
}: {
  title: ReactNode;
  intro?: ReactNode;
  action?: ReactNode;
  /** A link to the page above, shown over the title. */
  back?: ReactNode;
}) {
  return (
    <header className="mb-5 grid gap-2 md:mb-9">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="grid gap-1.5 md:gap-2">
          <h1 className="text-3xl">{title}</h1>
          {intro ? <p className="max-w-prose text-muted">{intro}</p> : null}
        </div>
        {action}
      </div>
    </header>
  );
}

/** A part of a page under its own heading, with an optional link to the rest of it. */
export function Section({
  title,
  intro,
  action,
  id,
  className,
  reveal = false,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  action?: ReactNode;
  id?: string;
  className?: string;
  /**
   * The heading enters when it is scrolled to: its words rise, then the rest. For pages that
   * present the site (the home page), not for pages where a task is done.
   */
  reveal?: boolean;
  children: ReactNode;
}) {
  const later = (turn: number) => (reveal ? { "data-reveal": "up", style: { "--i": turn } as CSSProperties } : {});
  return (
    <section id={id} className={cx("grid gap-4 md:gap-7", className)}>
      <div
        data-reveal-group={reveal ? "" : undefined}
        className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2"
      >
        <div className="grid gap-1">
          <h2 className="text-2xl" data-reveal={reveal ? "words" : undefined}>
            {reveal && typeof title === "string" ? <Words text={title} /> : title}
          </h2>
          {intro ? (
            <p className="max-w-prose text-sm text-muted" {...later(2)}>
              {intro}
            </p>
          ) : null}
        </div>
        {action && reveal ? <div {...later(3)}>{action}</div> : action}
      </div>
      {children}
    </section>
  );
}

/**
 * The action of a page (total and button). On phones it stays in reach above the bottom
 * bar; from tablets up it is an ordinary block where you place it.
 */
export function ActionBar({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cx(
        "above-nav sticky z-20 -mx-[var(--mq-gutter)] border-t border-line-strong bg-bg-raised px-[var(--mq-gutter)] py-2.5",
        "md:static md:mx-0 md:border-0 md:bg-transparent md:p-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
