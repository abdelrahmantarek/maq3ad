"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { millis, play, readingDirection } from "./play";

type Span = { left: number; width: number };

/**
 * One mark for a row of choices, sliding from the last choice to the new one instead of going
 * out here and coming on there. The mark (`data-thumb`) is drawn inside the chosen item, so it
 * is in its place without a script; this only plays the way it came. Give the returned ref to
 * the row.
 */
export function useSlidingThumb<T extends HTMLElement>(chosen: string | null): RefObject<T | null> {
  const row = useRef<T>(null);
  const last = useRef<{ item: HTMLElement; from: Span; slide: Animation | null } | null>(null);

  useLayoutEffect(() => {
    const thumb = row.current?.querySelector<HTMLElement>("[data-thumb]");
    const item = thumb?.parentElement;
    if (!thumb || !item) {
      last.current = null;
      return;
    }
    const before = last.current;
    if (before?.item === item) return;
    const box = item.getBoundingClientRect();
    const to = thumb.getBoundingClientRect();
    let from: Span = to;
    if (before?.item.isConnected) {
      // Every item holds the mark the same way, so the old item says where it was.
      const old = before.item.getBoundingClientRect();
      from = { left: old.left + to.left - box.left, width: old.width - box.width + to.width };
      // Pressed again on the way: go on from where the mark is, not from where it was going.
      const done = before.slide?.effect?.getComputedTiming().progress;
      if (typeof done === "number") {
        from = {
          left: before.from.left + (from.left - before.from.left) * done,
          width: before.from.width + (from.width - before.from.width) * done,
        };
      }
    }
    const far = from.width > 0 && to.width > 0 && (from.left !== to.left || from.width !== to.width);
    const shift = from.left + from.width / 2 - (to.left + to.width / 2);
    const slide = far
      ? play(thumb, { transform: `translateX(${shift}px) scaleX(${from.width / to.width})` }, { easing: "--mq-expo", duration: "--mq-slow" })
      : null;
    last.current = { item, from: { left: from.left, width: from.width }, slide };
  }, [chosen]);

  return row;
}

/**
 * For what shows one day, week or month at a time: the next one comes a little from the side
 * the calendar runs to, the one before from the other. `value` sorts as text (an ISO date).
 */
export function useTurn<T extends HTMLElement>(value: string | null): RefObject<T | null> {
  const page = useRef<T>(null);
  const last = useRef(value);

  useLayoutEffect(() => {
    const before = last.current;
    last.current = value;
    if (!page.current || before === null || value === null || before === value) return;
    const side = (value > before ? 1 : -1) * readingDirection(page.current);
    // No further than the page's own margin, or the page could be scrolled sideways.
    play(page.current, { opacity: 0, translate: `${0.75 * side}rem 0` });
  }, [value]);

  return page;
}

/**
 * A list that is narrowed down: what stays moves to its new place, what is new comes on there.
 * Call `hold()` right before the change, while the old places can still be measured; pieces
 * are marked with `data-piece`. `shown` names what is in the list.
 */
export function useShuffle<T extends HTMLElement>(shown: string): { list: RefObject<T | null>; hold: () => void } {
  const list = useRef<T>(null);
  const places = useRef<Map<Element, DOMRect> | null>(null);
  const moving = useRef<Animation[]>([]);

  function hold(): void {
    if (!list.current || millis("--mq-base") === 0) return;
    places.current = new Map(
      [...list.current.querySelectorAll("[data-piece]")].map((piece) => [piece, piece.getBoundingClientRect()]),
    );
  }

  useLayoutEffect(() => {
    const before = places.current;
    places.current = null;
    if (!before || !list.current) return;
    for (const animation of moving.current) animation.cancel();
    const inView = (box: DOMRect) => box.bottom > 0 && box.top < window.innerHeight;
    // Measured together before anything is played: a page is laid out once, not once a piece.
    const pieces = [...list.current.querySelectorAll("[data-piece]")].map((piece) => ({
      piece,
      from: before.get(piece),
      to: piece.getBoundingClientRect(),
    }));
    moving.current = pieces.flatMap(({ piece, from, to }) => {
      if (!inView(to) && !(from && inView(from))) return [];
      if (from && from.left === to.left && from.top === to.top) return [];
      const start = from
        ? { translate: `${from.left - to.left}px ${from.top - to.top}px` }
        : { opacity: 0, scale: 0.97 };
      return play(piece, start, from ? { duration: "--mq-slow", easing: "--mq-expo" } : {}) ?? [];
    });
  }, [shown]);

  return { list, hold };
}
