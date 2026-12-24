"use client";

import { useEffect } from "react";

const EXPO = "cubic-bezier(0.16, 1, 0.3, 1)";
/** How long an entrance takes, the gap between siblings, and how many of them wait their turn. */
const ENTER = 800;
const STEP = 60;
const LAST_TURN = 6;

type Entrance = { from: Keyframe; duration: number };

/** Where each kind of entrance starts. It ends as the element was drawn. Mirrors styles/motion.css. */
function entranceOf(kind: string | undefined, rtl: boolean): Entrance | null {
  const far = rtl ? -1 : 1;
  switch (kind) {
    case "up":
      return { from: { opacity: 0, translate: "0 1.75rem" }, duration: ENTER };
    case "start":
      return { from: { opacity: 0, translate: `${-2.5 * far}rem 0` }, duration: ENTER };
    case "end":
      return { from: { opacity: 0, translate: `${2.5 * far}rem 0` }, duration: ENTER };
    case "scale":
      return { from: { opacity: 0, scale: 0.94 }, duration: ENTER };
    case "pop":
      return { from: { opacity: 0, scale: 0.5 }, duration: ENTER * 0.7 };
    default:
      return null;
  }
}

/** An element's turn among its siblings: --i, or --d where it also has a place in a page's opening. */
const turnOf = (element: Element) => {
  const { style } = element as HTMLElement;
  return Math.min(Number(style.getPropertyValue("--i") || style.getPropertyValue("--d")) || 0, LAST_TURN);
};

/**
 * The site's only motion script. It adds what CSS cannot do alone: holding what starts below
 * the screen (`data-reveal`) until it is scrolled to, and the light under a mouse
 * (`data-spot`). Pages are complete without it: nothing is hidden before it has run, no
 * class or attribute is changed, and with reduced motion it does nothing at all.
 */
export function MotionRoot() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stop = new AbortController();
    const { signal } = stop;

    // ---- Reveals. Each piece is held at its first frame and played once; when it ends it
    // lets go of the element, so nothing it did is left behind.
    const held = new Map<Element, Animation[]>();
    const decided = new WeakSet<Element>();
    const hold = (element: Element, entrance: Entrance, delay: number) => {
      const animation = element.animate([{ ...entrance.from, offset: 0 }], {
        duration: entrance.duration,
        delay,
        easing: EXPO,
        fill: "backwards",
      });
      animation.pause();
      return animation;
    };
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) release(entry.target, true);
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    function release(anchor: Element, play: boolean) {
      for (const animation of held.get(anchor) ?? []) {
        if (play) animation.play();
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
        const turn = turnOf(element) * STEP;
        if (kind === "words") {
          for (const word of element.querySelectorAll(".mq-word > span")) {
            list.push(hold(word, { from: { transform: "translateY(125%)" }, duration: ENTER }, turn + turnOf(word) * STEP));
          }
        } else if (kind === "draw") {
          for (const line of element.querySelectorAll("[pathLength]")) {
            list.push(hold(line, { from: { strokeDasharray: 1, strokeDashoffset: 1 }, duration: ENTER * 1.5 }, turn));
          }
        } else {
          const entrance = entranceOf(kind, getComputedStyle(element).direction === "rtl");
          if (entrance) list.push(hold(element, entrance, turn));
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

    // ---- A light under the mouse, on whatever has data-spot.
    let spotFrame = 0;
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      let lit: HTMLElement | null = null;
      let last: PointerEvent | null = null;
      const dim = () => {
        lit?.style.removeProperty("--so");
        lit = null;
      };
      /** What the mouse is over: the lit thing itself, or the one inside what holds it. */
      const under = (event: PointerEvent) => {
        if (!(event.target instanceof Element)) return null;
        const host = event.target.closest<HTMLElement>("[data-spot], [data-spot-within]");
        if (!host || host.hasAttribute("data-spot")) return host;
        return host.querySelector<HTMLElement>("[data-spot]");
      };
      const place = () => {
        spotFrame = 0;
        if (!last) return;
        let target = under(last);
        const box = target?.getBoundingClientRect();
        const x = box ? last.clientX - box.left : -1;
        const y = box ? last.clientY - box.top : -1;
        if (!box || x < 0 || y < 0 || x > box.width || y > box.height) target = null;
        if (lit !== target) dim();
        if (!target) return;
        target.style.setProperty("--sx", `${Math.round(x)}px`);
        target.style.setProperty("--sy", `${Math.round(y)}px`);
        target.style.setProperty("--so", "1");
        lit = target;
      };
      document.addEventListener(
        "pointermove",
        (event) => {
          if (event.pointerType !== "mouse") return;
          last = event;
          spotFrame ||= requestAnimationFrame(place);
        },
        { passive: true, signal },
      );
      document.documentElement.addEventListener("pointerleave", dim, { signal });
    }

    return () => {
      stop.abort();
      added.disconnect();
      seen.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(spotFrame);
      for (const list of held.values()) for (const animation of list) animation.cancel();
    };
  }, []);

  return null;
}
