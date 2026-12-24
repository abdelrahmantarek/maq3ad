"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { useSlidingThumb } from "@/components/motion/use-motion";
import { isCurrent } from "@/lib/routes";
import { cx } from "@/lib/cx";

export type NavItem = { href: string; label: string; icon: ReactNode };
type Look = "header" | "bottom";

/**
 * Links of the header (tablets up) or of the bottom bar (phones), marking the open page with
 * one mark that slides from page to page.
 * On a page whose address is unknown while prerendering, the plain links are sent first
 * and the mark follows, so the shell never waits for the address.
 */
export function NavLinks({ items, look }: { items: readonly NavItem[]; look: Look }) {
  return (
    <Suspense fallback={<List items={items} look={look} pathname={null} />}>
      <CurrentList items={items} look={look} />
    </Suspense>
  );
}

function CurrentList(props: { items: readonly NavItem[]; look: Look }) {
  return <List {...props} pathname={usePathname()} />;
}

function List({ items, look, pathname }: { items: readonly NavItem[]; look: Look; pathname: string | null }) {
  const current = pathname === null ? undefined : items.find((item) => isCurrent(pathname, item.href))?.href;
  const row = useSlidingThumb<HTMLUListElement>(current ?? null);
  return (
    <ul ref={row} className={cx("isolate", look === "header" ? "flex items-center gap-0.5 lg:gap-1" : "grid h-full grid-cols-5 gap-1")}>
      {items.map((item) => {
        const here = item.href === current;
        return (
          <li key={item.href} className={look === "bottom" ? "min-w-0" : undefined}>
            <Link
              href={item.href}
              aria-current={here ? "page" : undefined}
              className={cx(
                "relative transition-colors",
                look === "header"
                  ? "flex min-h-11 items-center rounded-full px-2 text-sm font-bold @min-[44rem]:px-2.5 @min-[58rem]:px-4.5 @min-[58rem]:text-base"
                  : "grid h-full content-center justify-items-center rounded-control text-center",
                here ? "text-green" : look === "header" ? "text-text hover:text-green" : "text-muted hover:text-green",
              )}
            >
              {here ? (
                <span
                  data-thumb=""
                  aria-hidden="true"
                  className={cx("absolute inset-0 -z-1 bg-accent-soft", look === "header" ? "rounded-full" : "rounded-control")}
                />
              ) : null}
              {look === "bottom" ? (
                <>
                  <span className="grid [&>svg]:size-5">{item.icon}</span>
                  {/* The room below is for the dots of a final yeh, which the cut would take off. */}
                  <span className={cx("-mb-1 max-w-full truncate py-1 text-[min(0.65625rem,3.4vw)] leading-tight", here && "font-bold")}>
                    {item.label}
                  </span>
                </>
              ) : (
                item.label
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
