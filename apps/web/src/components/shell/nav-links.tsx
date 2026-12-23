"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { isCurrent } from "@/lib/routes";
import { cx } from "@/lib/cx";

export type NavItem = { href: string; label: string; icon: ReactNode };
type Look = "header" | "bottom";

/**
 * Links of the header (tablets up) or of the bottom bar (phones), marking the open page.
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
  return (
    <ul className={look === "header" ? "flex items-center gap-1" : "grid h-full grid-cols-5"}>
      {items.map((item) => {
        const current = pathname !== null && isCurrent(pathname, item.href);
        return (
          <li key={item.href} className={look === "bottom" ? "min-w-0" : undefined}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cx(
                "transition-colors",
                look === "header"
                  ? "relative flex min-h-11 items-center rounded-control px-1.5 text-sm font-bold @min-[44rem]:px-3 @min-[58rem]:px-4 @min-[58rem]:text-base " +
                      "after:absolute after:inset-x-1.5 after:bottom-0.5 after:h-0.75 after:rounded-full after:transition-colors @min-[44rem]:after:inset-x-3 @min-[58rem]:after:inset-x-4"
                  : "grid h-full content-center justify-items-center gap-0.5 px-0.5 text-center",
                current ? "text-text" : "text-muted hover:text-text",
                look === "header" && (current ? "after:bg-accent" : "after:bg-transparent"),
              )}
            >
              {look === "bottom" ? (
                <>
                  <span
                    className={cx(
                      "grid h-7 w-12 place-items-center rounded-seat transition-colors",
                      current && "bg-accent text-accent-ink",
                    )}
                  >
                    {item.icon}
                  </span>
                  <span className="max-w-full truncate text-[0.6875rem] leading-tight font-bold">{item.label}</span>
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
