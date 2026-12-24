"use client";

import { useState } from "react";

/**
 * Digits that roll like a scoreboard: when one changes, the old one leaves upwards and the
 * new one arrives from below (styles/motion.css). Only the changed places move. Assistive
 * technology gets the whole text as one name, not a run of single characters.
 */
export function Digits({ text }: { text: string }) {
  const [pair, setPair] = useState({ now: text, was: text });
  if (pair.now !== text) setPair({ now: text, was: pair.now });

  const now = Array.from(text);
  const was = Array.from(pair.was);
  const comparable = was.length === now.length;
  return (
    <span role="img" aria-label={text} className="mq-digits">
      {now.map((character, place) => {
        // After a change of length (dashes to numbers, 9 to 10) there is no digit to send away.
        const before = comparable ? was[place] : "";
        return (
          <span key={`${place}${character}`} className="mq-digit" data-was={before === character ? undefined : before}>
            <span>{character}</span>
          </span>
        );
      })}
    </span>
  );
}
