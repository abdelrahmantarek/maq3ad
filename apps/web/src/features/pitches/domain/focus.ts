/**
 * Moves the focus to `target` and scrolls until it is on screen. The scroll is asked for by
 * itself, because Safari on a phone does not scroll to what a script focuses.
 */
export function focusOnScreen(target: HTMLElement | null, block: ScrollLogicalPosition = "nearest"): void {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block });
}
