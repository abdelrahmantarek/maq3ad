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
    <ul ref={row} className={look === "header" ? "flex items-center gap-1" : "grid h-full grid-cols-5"}>
      {items.map((item) => {
        const here = item.href === current;
        return (
          <li key={item.href} className={look === "bottom" ? "min-w-0" : undefined}>
            <Link
              href={item.href}
              aria-current={here ? "page" : undefined}
              className={cx(
                "transition-colors",
                look === "header"
                  ? "relative flex min-h-11 items-center rounded-control px-1.5 text-sm font-bold @min-[44rem]:px-3 @min-[58rem]:px-4 @min-[58rem]:text-base"
                  : "grid h-full content-center justify-items-center gap-0.5 px-0.5 text-center",
                here ? "text-text" : "text-muted hover:text-text",
              )}
            >
              {look === "bottom" ? (
                <>
                  <span
                    className={cx(
                      "relative grid h-7 w-12 place-items-center rounded-seat transition-colors",
                      here && "text-accent-ink",
                    )}
                  >
                    {here ? (
                      <span data-thumb="" aria-hidden="true" className="absolute inset-0 -z-1 rounded-seat bg-accent" />
                    ) : null}
                    {item.icon}
                  </span>
                  <span className="max-w-full truncate text-[0.6875rem] leading-tight font-bold">{item.label}</span>
                </>
              ) : (
                <>
                  {item.label}
                  {here ? (
                    <span
                      data-thumb=""
                      aria-hidden="true"
                      className="absolute inset-x-1.5 bottom-0.5 h-0.75 rounded-full bg-accent @min-[44rem]:inset-x-3 @min-[58rem]:inset-x-4"
                    />
                  ) : null}
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
