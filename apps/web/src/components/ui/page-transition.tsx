"use client";

import { useSyncExternalStore, ViewTransition, type ReactNode } from "react";

const never = () => () => {};

/**
 * False in the HTML of a first load and true from then on. With names there, React's streaming
 * script animates late sections in too, and leaves a rejected promise behind when the tab is
 * hidden: what is named for a transition is named in the browser only.
 */
const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);

const changes = { default: "page", forward: "page-forward", back: "page-back" };

/**
 * The soft change from one page to the next, for moves inside the site only. A link that
 * leads deeper says `transitionTypes={["forward"]}` and one that leads up `["back"]`: the
 * pages then pass each other sideways (styles/globals.css).
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const change = useInBrowser() ? changes : "none";
  return (
    <ViewTransition enter={change} exit={change} default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * One thing that two pages show, such as a pitch or a crest: it travels from its place on the
 * one to its place on the other. The name is the thing's own, and stands once on a page.
 */
export function Shared({
  name,
  picture = false,
  children,
}: {
  name: string;
  /** It fills its box to the corners, so the corners stay round on the way. */
  picture?: boolean;
  children: ReactNode;
}) {
  const share = picture ? "shared shared-picture" : "shared";
  return (
    <ViewTransition name={name} share={useInBrowser() ? share : "none"} default="none">
      {children}
    </ViewTransition>
  );
}
