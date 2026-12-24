import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PlayOnce } from "@/components/motion/play-once";
import { cx } from "@/lib/cx";
import { ChevronEndIcon } from "./icons";
import { ImmersiveMark } from "./immersive-mark";
import { PageTransition } from "./page-transition";
import { Title, Words } from "./words";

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
  /** For the 3D seat picker: hides the footer and the phone's tabs. */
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
          width !== "bleed" && "shell pt-2.5 pb-12 md:pt-10 md:pb-24",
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

/** The page's only <h1>, what it is about in a sentence, and its main action. A title marks its coloured words: ui/words.tsx. */
export function PageHeader({
  title,
  intro,
  action,
  back,
  inBar = false,
}: {
  title: ReactNode;
  intro?: ReactNode;
  action?: ReactNode;
  /** A link to the page above, shown over the title; a phone has it in its top bar. */
  back?: ReactNode;
  /** The phone's top bar shows the title (lib/page-bar.ts): there it is only read out. */
  inBar?: boolean;
}) {
  return (
    <header className={cx("grid gap-2 md:mb-8", inBar && !intro && !action ? "max-md:contents" : "mb-3")}>
      {back}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="grid gap-1">
          <h1 className={cx("text-3xl", inBar && "max-md:sr-only")}>{typeof title === "string" ? <Title text={title} /> : title}</h1>
          {intro ? <p className="max-w-prose text-muted">{intro}</p> : null}
        </div>
        {action}
      </div>
    </header>
  );
}

/** A heading with the short upright dash that stands before every part of a page. */
export const sectionTitle =
  "flex items-center gap-2 text-2xl before:h-[1.05em] before:w-1 before:shrink-0 before:rounded-full before:bg-accent-bright " +
  "md:gap-2.5 md:before:w-1.25";

/** Next to a section's heading: the way to all of what it shows a few of. */
export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group -my-2 inline-flex min-h-11 items-center gap-0.5 text-sm font-bold text-green hover:underline hover:underline-offset-4"
    >
      {children}
      <ChevronEndIcon className="size-4 transition-transform duration-(--mq-base) group-hover:translate-x-[calc(0.125rem*var(--mq-dir))]" />
    </Link>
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
    <section id={id} className={cx("grid gap-2.5 md:gap-5", className)}>
      <div
        data-reveal-group={reveal ? "" : undefined}
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
      >
        <div className="grid gap-1">
          <h2 className={sectionTitle} data-reveal={reveal ? "words" : undefined}>
            <span>{typeof title !== "string" ? title : reveal ? <Words text={title} /> : <Title text={title} />}</span>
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
 * The action of a page (total and button). On phones it is a card that floats over the page
 * right above the tabs; from tablets up it is an ordinary block where you place it.
 *
 * It sticks within the box around it and cannot rise above the start of that box. So on a
 * phone that box has to start at the top of the page: make the bar a child of the page itself,
 * or give what is between them `max-md:contents`. Otherwise it is out of sight until the
 * visitor scrolls.
 */
export function ActionBar({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cx(
        "sticky bottom-[calc(var(--mq-bottom-inset)+0.5rem)] z-20 -mx-1 rounded-panel border border-line bg-surface p-3 shadow-overlay",
        "md:static md:mx-0 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
