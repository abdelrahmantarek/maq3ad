"use client";

import { useState, type CSSProperties } from "react";

/** The last digits turn first; from here on the rest turn together. */
const lastTurn = 5;

/**
 * Digits that roll like a scoreboard: when one changes, the old one leaves upwards and the
 * new one arrives from below, the last digit first (styles/motion.css). Only the changed
 * places move. `falling` turns the wheel the other way, for a total that got smaller.
 * Assistive technology gets the whole text as one name, not a run of single characters.
 */
export function Digits({ text, falling = false }: { text: string; falling?: boolean }) {
  const [pair, setPair] = useState({ now: text, was: text });
  if (pair.now !== text) setPair({ now: text, was: pair.now });

  const now = Array.from(text);
  const was = Array.from(pair.was);
  const comparable = was.length === now.length;
  return (
    <span role="img" aria-label={text} className="mq-digits" data-falling={falling ? "" : undefined}>
      {now.map((character, place) => {
        // After a change of length (dashes to numbers, 9 to 10) there is no digit to send away.
        const before = comparable ? was[place] : "";
        return (
          <span
            key={`${place}${character}`}
            className="mq-digit"
            data-was={before === character ? undefined : before}
            style={{ "--i": Math.min(now.length - 1 - place, lastTurn) } as CSSProperties}
          >
            <span>{character}</span>
          </span>
        );
      })}
    </span>
  );
}
