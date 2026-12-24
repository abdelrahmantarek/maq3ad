import { useEffect, useRef, type RefObject } from "react";

/**
 * For a step that took the place of another one (`replaced`). The page keeps its scroll
 * position while its content changes, so a visitor who pressed a button at the end of a long
 * form would be left looking at the footer. This shows the start of the new step and moves
 * the focus to its title, for screen readers to go on from there.
 */
export function useStepStart(replaced: boolean): RefObject<HTMLDivElement | null> {
  const step = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!replaced || !step.current) return;
    // The title belongs to a shared component, which has no reason to be focusable elsewhere.
    const title = step.current.querySelector<HTMLElement>("h2");
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
    step.current.scrollIntoView({ block: "start" });
    // What the step is for comes last in it, and must not be cut off by a short screen.
    step.current.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [replaced]);

  return step;
}
