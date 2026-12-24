/** Any custom property of styles/tokens.css that is about motion. */
type Token = `--mq-${string}`;

const known = new Map<Token, string>();
let still: boolean | undefined;

/** Read from the page once: asking for a style again between two animations would lay it out again. */
function token(name: Token): string {
  // The tokens change with this preference, and only with it.
  const { matches } = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (matches !== still) known.clear();
  still = matches;
  let value = known.get(name);
  if (value === undefined) {
    value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    known.set(name, value);
  }
  return value;
}

/**
 * A duration from the tokens, in milliseconds. It is 0 with reduced motion, because the tokens
 * are; whoever plays something then plays nothing.
 */
export function millis(name: Token): number {
  const value = token(name);
  return (Number.parseFloat(value) || 0) * (value.endsWith("ms") ? 1 : 1000);
}

export type Timing = {
  duration?: Token;
  easing?: Token;
  /** Milliseconds, made of tokens too. */
  delay?: number;
};

/**
 * Plays an element from somewhere to where the page draws it, and leaves nothing behind. For
 * movements that depend on what was on screen before, which CSS cannot know; anything else
 * belongs in styles/motion.css. Two keyframes play as they are. Returns null when there is
 * nothing to play.
 */
export function play(
  element: Element,
  from: Keyframe | Keyframe[],
  { duration = "--mq-base", easing = "--mq-ease", delay = 0 }: Timing = {},
): Animation | null {
  const time = millis(duration);
  if (time === 0) return null;
  const frames = Array.isArray(from) ? from : [{ ...from, offset: 0 }];
  return element.animate(frames, { duration: time, delay, easing: token(easing), fill: "backwards" });
}

/** 1 where a line of text runs to the right, -1 where it runs to the left. */
export const readingDirection = (element: Element) => (getComputedStyle(element).direction === "rtl" ? -1 : 1);

/**
 * What was just picked settles into place, from the handler that picked it. For days and
 * months, where one is already chosen when the page opens and must not move then; what starts
 * out unchosen can use the `pick` utility.
 */
export const settle = (element: Element | null) => element && play(element, { scale: 0.93 }, { easing: "--mq-expo" });
