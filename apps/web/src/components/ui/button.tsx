import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Spinner } from "./spinner";

/**
 * primary: the one thing to do next, a teal capsule. secondary: outlined in mint, for everything
 * else. ghost: quiet, in rows and bars. danger: cancels or deletes.
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "action shadow-action",
  secondary: "border-[1.5px] border-line-strong bg-surface text-green hover:bg-accent-soft disabled:opacity-50 aria-disabled:opacity-50",
  ghost: "text-green hover:bg-accent-soft disabled:opacity-50 aria-disabled:opacity-50",
  danger: "bg-danger-solid text-accent-ink hover:bg-danger-hover active:bg-danger-press disabled:opacity-50 aria-disabled:opacity-50",
};

/*
 * On a phone every size looks smaller than the 44px it can be touched on: an invisible ::after
 * carries the rest. It has a height of its own: an inset would count from inside a border. A
 * phone draws `sm` 32px high, `md` 36px and `lg` 40px; from `md` up they are 36, 46 and 54px.
 */
const reach =
  "max-md:after:absolute max-md:after:inset-x-0 max-md:after:top-1/2 max-md:after:h-11 max-md:after:-translate-y-1/2";

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3.5 py-1 text-sm after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 md:min-h-9 md:px-4",
  md: cx("min-h-9 px-4 py-1 text-base md:min-h-11.5 md:px-6 md:py-2", reach),
  lg: cx("min-h-10 px-5 py-1.5 text-lg md:min-h-13.5 md:px-8 md:py-2", reach),
};

const shared =
  "relative inline-flex items-center justify-center gap-2 rounded-full text-center font-bold select-none press";

/** The look of a button, for the rare element that is neither a button nor a link. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cx(shared, variants[variant], sizes[size], className);
}

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon before the text, for example <TicketIcon />. */
  icon?: ReactNode;
  /** Fills the width of its container. */
  block?: boolean;
};

export type ButtonProps = ComponentProps<"button"> &
  Common & {
    /** Shows a spinner and ignores presses, while keeping the button's size and focus. */
    busy?: boolean;
  };

export function Button({
  variant,
  size,
  icon,
  block,
  busy = false,
  className,
  children,
  type = "button",
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={busy ? "button" : type}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : onClick}
      className={buttonClass(variant, size, cx(block && "w-full", className))}
    >
      {busy ? <Spinner /> : icon}
      {children}
    </button>
  );
}

export type LinkButtonProps = ComponentProps<typeof Link> & Common;

/** A link that looks like a button: use it whenever pressing changes the address. */
export function LinkButton({ variant, size, icon, block, className, children, ...rest }: LinkButtonProps) {
  return (
    <Link {...rest} className={buttonClass(variant, size, cx(block && "w-full", className))}>
      {icon}
      {children}
    </Link>
  );
}

export type IconButtonProps = Omit<ComponentProps<"button">, "aria-label" | "children"> & {
  /** What the button does; read by screen readers and shown as a tooltip. */
  label: string;
  icon: ReactNode;
  /** on-green: for a green block, such as a message. */
  variant?: "ghost" | "secondary" | "on-green";
};

const iconLooks = {
  ghost: "text-muted hover:bg-accent-soft hover:text-green",
  secondary: "border border-line bg-surface text-green shadow-raised hover:bg-accent-soft",
  "on-green": "text-green-ink hover:bg-green-hover",
};

export function IconButton({ label, icon, variant = "ghost", className, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        "inline-grid size-11 shrink-0 place-items-center rounded-full press disabled:opacity-45",
        iconLooks[variant],
        className,
      )}
    >
      {icon}
    </button>
  );
}
