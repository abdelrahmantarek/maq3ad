"use client";

import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { pageWindow } from "@/lib/pages";
import { fill } from "@/lib/text";
import { cx } from "@/lib/cx";
import { ChevronEndIcon, ChevronStartIcon } from "./icons";

const cell = "grid min-h-11 min-w-11 place-items-center rounded-control px-2 text-sm font-bold transition-colors";

/**
 * Pages of a list as real links; the page number lives in the URL (`?page=2`) next to the
 * filters given in `query`. Renders nothing for a single page.
 */
export function Pagination({
  path,
  query = {},
  page,
  pageSize,
  total,
}: {
  /** Path with the locale: localePath(locale, "/matches"). */
  path: string;
  query?: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const t = useMessages("common").ui;
  const locale = useLocale();
  const count = Math.max(1, Math.ceil(total / pageSize));
  if (count === 1) return null;

  function hrefOf(target: number): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
    if (target > 1) params.set("page", String(target));
    const search = params.toString();
    return search ? `${path}?${search}` : path;
  }

  const step = (target: number, label: string, icon: React.ReactNode) =>
    target < 1 || target > count ? (
      <span className={cx(cell, "text-subtle opacity-40")}>{icon}</span>
    ) : (
      <Link href={hrefOf(target)} aria-label={label} className={cx(cell, "text-muted hover:bg-surface-2 hover:text-text")}>
        {icon}
      </Link>
    );

  return (
    <nav aria-label={t.pagination}>
      <ul className="flex flex-wrap items-center justify-center gap-1">
        <li>{step(page - 1, t.previous, <ChevronStartIcon />)}</li>
        {pageWindow(page, count).map((n, index) =>
          n === null ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-subtle">
              …
            </li>
          ) : (
            <li key={n}>
              <Link
                href={hrefOf(n)}
                aria-label={fill(t.page, { page: formatNumber(n, locale) })}
                aria-current={n === page ? "page" : undefined}
                className={cx(cell, n === page ? "bg-accent-soft text-accent-text" : "text-muted hover:bg-surface-2 hover:text-text")}
              >
                {formatNumber(n, locale)}
              </Link>
            </li>
          ),
        )}
        <li>{step(page + 1, t.next, <ChevronEndIcon />)}</li>
      </ul>
    </nav>
  );
}
