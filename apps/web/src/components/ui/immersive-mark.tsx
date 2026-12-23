"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Next keeps a page you leave in the document, hidden. Its `data-immersive` would go on
 * hiding the footer and the phone's navigation on every page after it, so the mark comes off
 * while the page is hidden (effects are undone then) and back on when it returns.
 */
export function ImmersiveMark() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const main = ref.current?.closest("main");
    main?.setAttribute("data-immersive", "");
    return () => main?.removeAttribute("data-immersive");
  }, []);
  return <span ref={ref} hidden />;
}
