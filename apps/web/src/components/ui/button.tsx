import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover rounded-seat",
  secondary: "bg-surface-2 text-text border border-line hover:bg-surface-3 rounded-control",
  ghost: "text-text hover:bg-surface-2 rounded-control",
  danger: "bg-danger-solid text-text hover:bg-danger-hover rounded-control",
};

/*
 * `sm`, and `md` on a phone, look smaller but keep a 44px touch area through their invisible
 * ::after. A phone draws `md` 40px high and `lg` 44px; from `md` up they are 44px and 52px.
 */
const sizes: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 py-1 text-sm after:absolute after:inset-x-0 after:-inset-y-1",
  md:
    "min-h-10 px-4 py-1.5 text-base max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-0.5 " +
    "md:min-h-11 md:px-5 md:py-2",
  lg: "min-h-11 px-5 py-2 text-lg md:min-h-13 md:px-7 md:py-2.5",
};

const shared =
  "relative inline-flex items-center justify-center gap-2 text-center font-bold select-none " +
  "transition-[background-color,color,border-color,translate] active:translate-y-px " +
  "disabled:opacity-50 disabled:active:translate-y-0 aria-disabled:opacity-50";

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
  variant?: "ghost" | "secondary";
};

export function IconButton({ label, icon, variant = "ghost", className, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        "inline-grid size-11 shrink-0 place-items-center rounded-control transition-colors disabled:opacity-50",
        variant === "secondary"
          ? "border border-line bg-surface-2 text-text hover:bg-surface-3"
          : "text-muted hover:bg-surface-2 hover:text-text",
        className,
      )}
    >
      {icon}
    </button>
  );
}
