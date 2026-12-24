import type { CSSProperties } from "react";

/** What flies off when the check lands: turns around the circle, how far, and in which colour. */
const sparks = [
  { turn: 12, far: 0.92, look: "h-[0.13em] w-[0.05em] bg-done" },
  { turn: 48, far: 1.05, look: "size-[0.075em] bg-warn-bright" },
  { turn: 84, far: 0.9, look: "h-[0.11em] w-[0.05em] bg-accent-bright" },
  { turn: 120, far: 1.02, look: "size-[0.06em] bg-done" },
  { turn: 156, far: 0.88, look: "h-[0.13em] w-[0.05em] bg-warn-bright" },
  { turn: 192, far: 0.98, look: "size-[0.075em] bg-accent-bright" },
  { turn: 228, far: 0.9, look: "h-[0.11em] w-[0.05em] bg-done" },
  { turn: 264, far: 1.05, look: "size-[0.06em] bg-warn-bright" },
  { turn: 300, far: 0.92, look: "h-[0.13em] w-[0.05em] bg-accent-bright" },
  { turn: 336, far: 1, look: "size-[0.075em] bg-done" },
];

/**
 * A booking is made: a large green circle lands, its check draws itself, and rings and sparks go out
 * from it. Everything is measured in the circle's own size. The title under it says it in words.
 */
export function SuccessMark() {
  return (
    <span aria-hidden="true" className="relative my-1 grid size-[1em] place-items-center text-[5rem] leading-none md:my-3 md:text-[6.5rem]">
      <span className="ripple absolute inset-0 rounded-full bg-done [--d:5]" />
      <span className="ripple absolute inset-0 rounded-full bg-done [--d:11]" />
      {sparks.map(({ turn, far, look }) => (
        <span
          key={turn}
          className={`burst absolute rounded-full ${look}`}
          style={{ "--turn": `${turn}deg`, "--far": `${-far}em` } as CSSProperties}
        />
      ))}
      <span className="stamp done relative grid size-full place-items-center rounded-full text-accent-ink">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-[0.58em]"
        >
          <path pathLength={1} d="M5 12.5 9.75 17 19 7.5" className="draw [--d:5]" />
        </svg>
      </span>
    </span>
  );
}
