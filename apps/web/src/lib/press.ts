/**
 * A message that appears under a field as the visitor leaves it moves everything below it. When
 * the field is left by pressing a button, the button moves from under the pointer between the
 * press and its release, and the browser gives the click to nobody: the first press on "Create
 * account" did nothing. So what leaving a field would show waits here until the press is over
 * and its click has been handled. Leaving a field with the keyboard waits for nothing.
 */

/** How long the click of a finished press may take to arrive: a touch sends it a moment later. */
export const CLICK_WAIT = 350;

type Source = Pick<EventTarget, "addEventListener">;

export type PressGate = {
  /** Runs now, or as soon as the press that is under way has ended and its click was handled. */
  afterPress(run: () => void): void;
};

export function watchPresses(source: Source): PressGate {
  let pressed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waiting: (() => void)[] = [];

  const release = () => {
    pressed = false;
    clearTimeout(timer);
    timer = undefined;
    for (const run of waiting.splice(0)) run();
  };
  const releaseIn = (delay: number) => {
    if (!pressed) return;
    clearTimeout(timer);
    timer = setTimeout(release, delay);
  };

  source.addEventListener(
    "pointerdown",
    () => {
      pressed = true;
      clearTimeout(timer);
      timer = undefined;
    },
    true,
  );
  source.addEventListener("pointerup", () => releaseIn(CLICK_WAIT), true);
  source.addEventListener("pointercancel", () => releaseIn(CLICK_WAIT), true);
  // After the handlers of the click itself, which are still to run when this one does.
  source.addEventListener("click", () => releaseIn(0), true);
  // A press that ends where no event reaches the page: another window, a system dialog.
  source.addEventListener("blur", release);

  return {
    afterPress(run) {
      if (pressed) waiting.push(run);
      else run();
    },
  };
}

const gate = typeof window === "undefined" ? null : watchPresses(window);

/** See the top of this file. On the server it runs at once. */
export function afterPress(run: () => void): void {
  if (gate) gate.afterPress(run);
  else run();
}
