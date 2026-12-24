"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { ChevronStartIcon } from "@/components/ui/icons";
import { useLocale, useMessages } from "@/lib/messages";
import { mayStepBack, pageBar } from "@/lib/page-bar";
import { localePath } from "@/lib/routes";

/** The part of the browser's list of visited pages used here. Not every browser has it. */
type Visited = { currentEntry: { index: number } | null; entries(): { url: string | null }[] };

/** The page before this one in the tab, when it is one of the site's own and the browser says so. */
function pageBefore(): string | null {
  const { navigation } = window as { navigation?: Visited };
  const index = navigation?.currentEntry?.index;
  if (!index) return null;
  const url = navigation.entries()[index - 1]?.url;
  return url ? new URL(url).pathname : null;
}

/**
 * The phone's top bar on a page below the main sections: the way back and the page's title, in
 * the place of the logo and the city (styles/globals.css). The page's own <h1> stays for those
 * who do not see the bar.
 */
export function PageBar() {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const t = useMessages("common");
  const bar = pageBar(pathname);
  if (bar.kind !== "inner") return <span data-page={bar.kind} hidden />;

  const stepBack = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || !mayStepBack(pathname, pageBefore())) return;
    event.preventDefault();
    router.back();
  };
  return (
    <div data-page="inner" className="contents md:hidden">
      <Link
        href={localePath(locale, bar.parent)}
        transitionTypes={["back"]}
        onClick={stepBack}
        aria-label={t.actions.back}
        className="relative grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-green shadow-raised press after:absolute after:-inset-1"
      >
        <ChevronStartIcon className="size-5" />
      </Link>
      <p data-page-title="" aria-hidden="true" className="min-w-0 flex-1 truncate text-center text-lg font-bold text-green">
        {{ ...t.footer, ...t.pages }[bar.name]}
      </p>
    </div>
  );
}
