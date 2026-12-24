"use client";

import { useEffect } from "react";
import { millis, play, readingDirection } from "./play";

/** How many siblings wait their turn; the ones after them come with the last. */
const LAST_TURN = 6;

/** Where each kind of entrance starts. It ends as the element was drawn. Mirrors styles/motion.css. */
function entranceOf(kind: string | undefined, element: Element): Keyframe | null {
  switch (kind) {
    case "up":
      return { opacity: 0, translate: "0 1.75rem" };
    case "start":
      return { opacity: 0, translate: `${-2.5 * readingDirection(element)}rem 0` };
    case "end":
      return { opacity: 0, translate: `${2.5 * readingDirection(element)}rem 0` };
    case "scale":
      return { opacity: 0, scale: 0.94 };
    case "pop":
      return { opacity: 0, scale: 0.5 };
    default:
      return null;
  }
}

/** A line that draws itself; the shape has pathLength="1". Both ends are said: a dash does not fade into none. */
const drawn = [
  { strokeDasharray: "1", strokeDashoffset: "1" },
  { strokeDasharray: "1", strokeDashoffset: "0" },
];

/** An element's turn among its siblings: --i, or --d where it also has a place in a page's opening. */
const turnOf = (element: Element) => {
  const { style } = element as HTMLElement;
  return Math.min(Number(style.getPropertyValue("--i") || style.getPropertyValue("--d")) || 0, LAST_TURN);
};

/**
 * The site's only motion script. It adds what CSS cannot do alone: holding what starts below
 * the screen (`data-reveal`) until it is scrolled to. Pages are complete without it: nothing is hidden before it has run, no
 * class or attribute is changed, and with reduced motion it does nothing at all.
 */
export function MotionRoot() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const step = millis("--mq-step");
    const stop = new AbortController();
    const { signal } = stop;

    // ---- Reveals. Each piece is held at its first frame and played once; when it ends it
    // lets go of the element, so nothing it did is left behind.
    const held = new Map<Element, Animation[]>();
    const decided = new WeakSet<Element>();
    const hold = (element: Element, from: Keyframe | Keyframe[], delay: number): Animation[] => {
      const animation = play(element, from, { duration: "--mq-enter", easing: "--mq-expo", delay });
      animation?.pause();
      return animation ? [animation] : [];
    };
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) release(entry.target, true);
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    function release(anchor: Element, enter: boolean) {
      for (const animation of held.get(anchor) ?? []) {
        if (enter) animation.play();
        else animation.cancel();
      }
      held.delete(anchor);
      seen.unobserve(anchor);
    }
    const arm = () => {
      for (const anchor of held.keys()) if (!anchor.isConnected) release(anchor, false);
      const fold = window.innerHeight;
      for (const element of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
        if (decided.has(element)) continue;
        decided.add(element);
        // Pieces of one group enter together, when the group does. What can already be seen,
        // even in part, is never taken away.
        const anchor = element.closest("[data-reveal-group]") ?? element;
        if (anchor.getBoundingClientRect().top < fold) continue;
        const list = held.get(anchor) ?? [];
        const kind = element.dataset.reveal;
        const turn = turnOf(element) * step;
        if (kind === "words") {
          for (const word of element.querySelectorAll(".mq-word > span")) {
            list.push(...hold(word, { transform: "translateY(125%)" }, turn + turnOf(word) * step));
          }
        } else if (kind === "draw") {
          for (const line of element.querySelectorAll("[pathLength]")) {
            list.push(...hold(line, drawn, turn));
          }
        } else {
          const from = entranceOf(kind, element);
          if (from) list.push(...hold(element, from, turn));
        }
        if (list.length === 0) continue;
        held.set(anchor, list);
        seen.observe(anchor);
      }
    };
    arm();

    // Pages change without a reload, and parts of a page arrive late: arm what is new, one
    // frame later, when the new page has taken its scroll position.
    let frame = 0;
    const added = new MutationObserver((records) => {
      if (frame) return;
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (!node.hasAttribute("data-reveal") && !node.querySelector("[data-reveal]")) continue;
          frame = requestAnimationFrame(() => {
            frame = 0;
            arm();
          });
          return;
        }
      }
    });
    added.observe(document.body, { childList: true, subtree: true });

    // The end of a page cannot be scrolled past: whatever is still waiting there comes in.
    window.addEventListener(
      "scroll",
      () => {
        if (held.size === 0) return;
        if (window.innerHeight + window.scrollY < document.documentElement.scrollHeight - 2) return;
        for (const anchor of [...held.keys()]) release(anchor, true);
      },
      { passive: true, signal },
    );

    // Paper has no scroll position: print everything.
    window.addEventListener("beforeprint", () => [...held.keys()].forEach((anchor) => release(anchor, false)), { signal });

    return () => {
      stop.abort();
      added.disconnect();
      seen.disconnect();
      cancelAnimationFrame(frame);
      for (const list of held.values()) for (const animation of list) animation.cancel();
    };
  }, []);

  return null;
}
