import { Fragment, type CSSProperties } from "react";

/**
 * A line of text cut into words, so that each can rise out of its own line: put it in a
 * heading that has `data-load="words"` or `data-reveal="words"` (styles/motion.css). Words
 * are split at spaces only, never inside one: Arabic letters join.
 */
export function Words({ text }: { text: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return words.map((word, index) => (
    <Fragment key={index}>
      {index > 0 ? " " : null}
      <span className="mq-word">
        <span style={{ "--i": index } as CSSProperties}>{word}</span>
      </span>
    </Fragment>
  ));
}
