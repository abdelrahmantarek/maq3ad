"use client";

import { useSyncExternalStore, ViewTransition, type ReactNode } from "react";

const never = () => () => {};

/**
 * The soft change from one page to the next, for moves inside the site only. In the HTML of a
 * first load the names are "none": with a name there, React's streaming script animates late
 * sections in too, and leaves a rejected promise behind when the tab is hidden.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const name = inBrowser ? "page" : "none";
  return (
    <ViewTransition enter={name} exit={name} default="none">
      {children}
    </ViewTransition>
  );
}
