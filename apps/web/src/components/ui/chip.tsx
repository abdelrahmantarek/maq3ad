import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { CloseIcon } from "./icons";

const looks = {
  /** Chosen: a seat in the order. */
  accent: "action",
  /** Applied: a filter that narrows the list. */
  green: "bg-accent-soft text-accent-text",
  plain: "border border-line bg-surface text-muted",
};

const shape = "relative inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs md:min-h-8 md:px-3 font-bold whitespace-nowrap";

/** One of several small things that were chosen. With `onRemove` it carries a button that lets go of it. */
export function Chip({
  tone = "plain",
  onRemove,
  removeLabel,
  className,
  children,
}: {
  tone?: keyof typeof looks;
  onRemove?: () => void;
  /** What the button does, with the thing's name: "Remove seat 12". */
  removeLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cx(shape, looks[tone], className)}>
      {children}
      {onRemove ? (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="relative -me-1 grid size-5 place-items-center rounded-full press after:absolute after:-inset-3"
        >
          <CloseIcon className="size-3.5" />
        </button>
      ) : null}
    </span>
  );
}

/** A choice that is on or off by itself, for a row of filters. */
export function ChipToggle({
  pressed,
  className,
  children,
  ...rest
}: Omit<ComponentProps<"button">, "aria-pressed" | "type"> & { pressed: boolean }) {
  return (
    <button
      {...rest}
      type="button"
      aria-pressed={pressed}
      className={cx(
        shape,
        "min-h-8 px-3 text-sm press after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 disabled:opacity-45 md:min-h-11 md:px-5",
        pressed ? "action border border-transparent shadow-action" : cx(looks.plain, "hover:border-line-strong hover:text-green"),
        className,
      )}
    >
      {children}
    </button>
  );
}
