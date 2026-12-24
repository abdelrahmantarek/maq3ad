import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Spinner } from "./spinner";

/**
 * primary: the one thing to do next, orange. green: the other main way, next to it. secondary:
 * outlined, for everything else. ghost: quiet, in rows and bars. danger: cancels or deletes.
 */
export type ButtonVariant = "primary" | "green" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover active:bg-accent-press",
  green: "bg-green text-green-ink hover:bg-green-hover active:bg-green-press",
  secondary: "border-[1.5px] border-line-strong text-green hover:bg-surface-2 active:bg-surface-3",
  ghost: "text-text hover:bg-surface-2 active:bg-surface-3",
  danger: "bg-danger-solid text-accent-ink hover:bg-danger-hover active:bg-danger-press",
};

/*
 * `sm`, and `md` on a phone, look smaller but keep a 44px touch area through their invisible
 * ::after. It has a height of its own: an inset would count from inside a border. A phone draws
 * `md` 40px high and `lg` 44px; from `md` up they are 44px and 48px.
 */
const sizes: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 py-1 text-sm after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2",
  md:
    "min-h-10 px-4 py-1.5 text-base max-md:after:absolute max-md:after:inset-x-0 max-md:after:top-1/2 " +
    "max-md:after:h-11 max-md:after:-translate-y-1/2 md:min-h-11 md:px-5 md:py-2",
  lg: "min-h-11 px-5 py-2 text-lg md:min-h-12 md:px-6 md:text-base",
};

const shared =
  "relative inline-flex items-center justify-center gap-2 rounded-control text-center font-bold select-none " +
  "press disabled:opacity-45 aria-disabled:opacity-45";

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
  /** on-green: for a green block, such as a message or a ticket's header. */
  variant?: "ghost" | "secondary" | "on-green";
};

const iconLooks = {
  ghost: "text-muted hover:bg-surface-2 hover:text-text",
  secondary: "border-[1.5px] border-line-strong text-green hover:bg-surface-2",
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
        "inline-grid size-11 shrink-0 place-items-center rounded-control press disabled:opacity-45",
        iconLooks[variant],
        className,
      )}
    >
      {icon}
    </button>
  );
}
