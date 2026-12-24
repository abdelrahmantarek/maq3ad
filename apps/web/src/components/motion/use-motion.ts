"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { millis, play, readingDirection } from "./play";

type Place = { left: number; top: number; width: number };

/**
 * One mark for a row of choices, sliding from the last choice to the new one instead of going
 * out here and coming on there. The mark (`data-thumb`) is drawn inside the chosen item, so it
 * is in its place without a script; this only plays the way it came. Give the returned ref to
 * the row.
 */
export function useSlidingThumb<T extends HTMLElement>(chosen: string | null): RefObject<T | null> {
  const row = useRef<T>(null);
  const last = useRef<{ item: HTMLElement; from: Place; slide: Animation | null } | null>(null);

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
    let from: Place = to;
    if (before?.item.isConnected) {
      // Every item holds the mark the same way, so the old item says where it was.
      const old = before.item.getBoundingClientRect();
      from = {
        left: old.left + to.left - box.left,
        top: old.top + to.top - box.top,
        width: old.width - box.width + to.width,
      };
      // Pressed again on the way: go on from where the mark is, not from where it was going.
      const done = before.slide?.effect?.getComputedTiming().progress;
      if (typeof done === "number") {
        from = {
          left: before.from.left + (from.left - before.from.left) * done,
          top: before.from.top + (from.top - before.from.top) * done,
          width: before.from.width + (from.width - before.from.width) * done,
        };
      }
    }
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top - to.top;
    const far = from.width > 0 && to.width > 0 && (x !== 0 || y !== 0 || from.width !== to.width);
    const start = { transform: `translate(${x}px, ${y}px) scaleX(${from.width / to.width})` };
    const slide = far ? play(thumb, start, { easing: "--mq-expo", duration: "--mq-slow" }) : null;
    last.current = { item, from: { left: from.left, top: from.top, width: from.width }, slide };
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
 * are marked with `data-piece`.
 */
export function useShuffle<T extends HTMLElement>(): { list: RefObject<T | null>; hold: () => void } {
  const list = useRef<T>(null);
  const held = useRef<{ places: Map<Element, DOMRect>; at: number } | null>(null);
  const moving = useRef<Animation[]>([]);

  function hold(): void {
    if (!list.current || millis("--mq-base") === 0) return;
    held.current = {
      places: new Map(
        [...list.current.querySelectorAll("[data-piece]")].map((piece) => [piece, piece.getBoundingClientRect()]),
      ),
      at: performance.now(),
    };
  }

  // After every render, because a change that goes through the address arrives a render or two
  // later. What was held is used once, and not at all when nothing came of it for a while.
  useLayoutEffect(() => {
    if (!held.current || !list.current) return;
    const { places: before, at } = held.current;
    if (performance.now() - at > millis("--mq-enter")) {
      held.current = null;
      return;
    }
    const inView = (box: DOMRect) => box.bottom > 0 && box.top < window.innerHeight;
    // Measured together before anything is played: a page is laid out once, not once a piece.
    const pieces = [...list.current.querySelectorAll("[data-piece]")].map((piece) => ({
      piece,
      from: before.get(piece),
      to: piece.getBoundingClientRect(),
    }));
    const same = ({ from, to }: (typeof pieces)[number]) => from?.left === to.left && from.top === to.top;
    if (pieces.length === before.size && pieces.every(same)) return;
    held.current = null;
    for (const animation of moving.current) animation.cancel();
    moving.current = pieces.flatMap(({ piece, from, to }) => {
      if (!inView(to) && !(from && inView(from))) return [];
      if (same({ piece, from, to })) return [];
      const start = from
        ? { translate: `${from.left - to.left}px ${from.top - to.top}px` }
        : { opacity: 0, scale: 0.97 };
      return play(piece, start, from ? { duration: "--mq-slow", easing: "--mq-expo" } : {}) ?? [];
    });
  });

  return { list, hold };
}

/** What an open thing is about, and on its way out still what it was about: a question that was just answered does not change as it leaves. */
export function useWhileOpen<T>(open: boolean, value: T): T {
  const [last, setLast] = useState(value);
  if (open && last !== value) setLast(value);
  return open ? value : last;
}

/** True while something is open and for as long as it then takes to leave, so its way out is seen. */
export function usePresence(open: boolean): boolean {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  useEffect(() => {
    if (open || !present) return;
    const timer = setTimeout(() => setPresent(false), millis("--mq-base"));
    return () => clearTimeout(timer);
  }, [open, present]);

  return present;
}
