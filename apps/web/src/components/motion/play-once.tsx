"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Next keeps a page you leave in the document, hidden, and the browser would start its CSS
 * entrances over whenever it is shown again. A page opens once: on the way back everything is
 * where it was. Loops and what follows the scroll go on.
 */
export function PlayOnce() {
  const ref = useRef<HTMLSpanElement>(null);
  const page = useRef({ shown: false, left: false });

  useLayoutEffect(() => {
    const { current } = page;
    current.shown = true;
    if (current.left) {
      current.left = false;
      for (const animation of ref.current?.closest("main")?.getAnimations({ subtree: true }) ?? []) {
        const endless = animation.effect?.getComputedTiming().endTime === Infinity;
        if (animation instanceof CSSAnimation && animation.timeline === document.timeline && !endless) animation.finish();
      }
    }
    return () => {
      current.shown = false;
      // In development React undoes and redoes effects on the spot; that is not leaving.
      queueMicrotask(() => {
        current.left = !current.shown;
      });
    };
  }, []);

  return <span ref={ref} hidden />;
}
