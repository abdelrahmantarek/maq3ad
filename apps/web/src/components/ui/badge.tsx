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

/** A short fact about the thing next to it: a sport, a round, "Demo". */
export function Badge({
  tone = "neutral",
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
    <span
      className={cx(
        "inline-flex min-h-6 items-center gap-1.5 rounded-xs px-2 text-xs font-bold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

const solid: Record<Tone, string> = {
  neutral: "bg-surface-3 text-text",
  accent: "bg-accent text-accent-ink",
  success: "bg-success text-green-ink",
  warn: "bg-warn-solid text-text",
  danger: "bg-danger-solid text-accent-ink",
  info: "bg-green text-green-ink",
  pitch: "bg-pitch text-green-ink",
};

/** The state something is in, as a filled label. The words carry the meaning, not the colour. */
export function StatusPill({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex min-h-6 items-center rounded-xs px-2 text-xs font-bold whitespace-nowrap",
        solid[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
