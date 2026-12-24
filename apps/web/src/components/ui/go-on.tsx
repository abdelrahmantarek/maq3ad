import type { CSSProperties } from "react";
import { ChevronEndIcon } from "./icons";

/**
 * Inside the one button that goes on to a booking: three chevrons that light up towards where it
 * leads, and a light that crosses the button (styles/motion.css). Decoration: the button's own
 * words say what it does.
 */
export function GoOn() {
  return (
    <>
      <span aria-hidden="true" className="mq-trail flex [&>svg]:-mx-1.25 [&>svg]:size-4.5">
        {[0, 1, 2].map((turn) => (
          <ChevronEndIcon key={turn} style={{ "--i": turn } as CSSProperties} />
        ))}
      </span>
      <span aria-hidden="true" className="mq-sheen" />
    </>
  );
}
