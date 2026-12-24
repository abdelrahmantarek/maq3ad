import { Fragment, type CSSProperties } from "react";

type Piece = { text: string; bright: boolean };

/**
 * Titles mark their coloured words with brackets, "Choose [your match]", and a new line with a
 * line break. What the brackets hold is drawn in teal (components below); `plainTitle` is the
 * same text for the browser's tab and for anything that is read, not drawn.
 */
function linesOf(text: string): Piece[][] {
  return text.split("\n").map((line) =>
    line
      .split(/(\[[^\]]*\])/)
      .filter(Boolean)
      .map((part) => (part.startsWith("[") ? { text: part.slice(1, -1), bright: true } : { text: part, bright: false })),
  );
}

export const plainTitle = (text: string) => text.replace(/[[\]]/g, "").replace(/\s+/g, " ");

/** A title with its coloured words, standing still. */
export function Title({ text }: { text: string }) {
  return linesOf(text).map((line, row) => (
    <Fragment key={row}>
      {row > 0 ? <>{" "}<br /></> : null}
      {line.map((piece, index) =>
        piece.bright ? (
          <span key={index} className="text-green">
            {piece.text}
          </span>
        ) : (
          piece.text
        ),
      )}
    </Fragment>
  ));
}

/**
 * A title cut into words, so that each can rise out of its own line: put it in a heading that
 * has `data-load="words"` or `data-reveal="words"` (styles/motion.css). Words are split at
 * spaces only, never inside one: Arabic letters join.
 */
export function Words({ text }: { text: string }) {
  let turn = 0;
  return linesOf(text).map((line, row) => (
    <Fragment key={row}>
      {row > 0 ? <>{" "}<br /></> : null}
      {line
        .flatMap((piece) => piece.text.split(/\s+/).filter(Boolean).map((word) => ({ word, bright: piece.bright })))
        .map(({ word, bright }, index) => (
          <Fragment key={index}>
            {index > 0 ? " " : null}
            <span className={bright ? "mq-word text-green" : "mq-word"}>
              <span style={{ "--i": turn++ } as CSSProperties}>{word}</span>
            </span>
          </Fragment>
        ))}
    </Fragment>
  ));
}
