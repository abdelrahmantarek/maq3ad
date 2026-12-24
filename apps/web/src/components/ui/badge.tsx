import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export type Tone = "neutral" | "accent" | "success" | "warn" | "danger" | "info" | "pitch";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent-text",
  success: "bg-success-soft text-success",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  pitch: "bg-pitch-soft text-pitch-text",
};

const shape = "inline-flex min-h-5.5 items-center gap-1.25 rounded-full px-2 text-xs font-bold whitespace-nowrap md:min-h-7 md:px-3";

/** A short fact about the thing next to it: a sport, a round, a competition. */
export function Badge({
  tone = "accent",
  icon,
  className,
  children,
}: {
  tone?: Tone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cx(shape, tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

const dots: Record<Tone, string> = {
  neutral: "before:bg-subtle",
  accent: "before:bg-accent-bright",
  success: "before:bg-accent-bright",
  warn: "before:bg-warn-bright",
  danger: "before:bg-danger-bright",
  info: "before:bg-accent-bright",
  pitch: "before:bg-accent-bright",
};

/** The state something is in: a label with a dot of its colour. The words carry the meaning, not the colour. */
export function StatusPill({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cx(shape, "before:size-1.75 before:rounded-full", tones[tone], dots[tone], className)}>
      {children}
    </span>
  );
}
