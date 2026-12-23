import { cx } from "@/lib/cx";
import type { Sport, Surface } from "../api/types";

/** Court colours are mixed from the design tokens, so they follow the site's palette. */
const lit = (color: string, strength: number) => `color-mix(in oklab, ${color} ${strength}%, var(--mq-bg))`;
const orange = "color-mix(in oklab, var(--mq-warn) 38%, var(--mq-danger-solid))";
const timber = "color-mix(in oklab, var(--mq-warn) 45%, var(--mq-danger))";
/** Two pools of light from the far corners and a darker near side. */
const floodlight =
  "radial-gradient(70% 90% at 12% 0%, color-mix(in oklab, var(--mq-text) 24%, transparent), transparent 70%)," +
  "radial-gradient(70% 90% at 88% 0%, color-mix(in oklab, var(--mq-text) 24%, transparent), transparent 70%)," +
  "linear-gradient(to bottom, transparent 55%, color-mix(in oklab, var(--mq-bg) 55%, transparent))";
const blue = "color-mix(in oklab, var(--mq-info) 72%, var(--mq-accent-ink))";

function groundOf(sport: Sport, surface: Surface): string {
  if (sport === "padel") return blue;
  if (surface === "clay") return orange;
  if (surface === "wood") return timber;
  if (surface === "hard") return "var(--mq-accent)";
  return "var(--mq-pitch)";
}

/** Top-down drawing of a floodlit court. Purely illustrative. */
export function PitchArt({ sport, surface, className }: { sport: Sport; surface: Surface; className?: string }) {
  const ground = groundOf(sport, surface);
  const football = sport === "football5" || sport === "football7";
  const bands = sport === "football7" ? 10 : 8;
  const width = 164 / bands;
  return (
    <div className={cx("relative overflow-hidden", className)} aria-hidden="true">
      <svg
        viewBox="0 0 200 120"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
        fill="none"
        stroke="var(--mq-text)"
        strokeOpacity="0.82"
        strokeWidth="1.2"
      >
        <rect width="200" height="120" fill={lit(ground, 26)} stroke="none" />
        <rect x="18" y="14" width="164" height="92" fill={lit(ground, 82)} stroke="none" />
        {football && (
          <>
            {Array.from({ length: bands / 2 }, (_, i) => (
              <rect key={i} x={18 + i * 2 * width} y="14" width={width} height="92" fill={lit(ground, 70)} stroke="none" />
            ))}
            <rect x="18" y="14" width="164" height="92" />
            <path d="M100 14v92" />
            <circle cx="100" cy="60" r={sport === "football7" ? 15 : 12} />
            <circle cx="100" cy="60" r="1" fill="var(--mq-text)" />
            {sport === "football7" ? (
              <path d="M18 32h26v56H18M182 32h-26v56h26M18 46h10v28H18M182 46h-10v28h10" />
            ) : (
              <path d="M18 34a26 26 0 0 1 26 26a26 26 0 0 1-26 26M182 34a26 26 0 0 0-26 26a26 26 0 0 0 26 26" />
            )}
            <path d="M18 51h-5v18h5M182 51h5v18h-5" />
          </>
        )}
        {sport === "padel" && (
          <>
            <rect x="18" y="14" width="164" height="92" strokeWidth="2.6" strokeOpacity="0.5" />
            <path d="M48 14v92M152 14v92M48 60h104" />
            <path d="M100 10v100" strokeWidth="2" strokeDasharray="2.6 1.8" />
          </>
        )}
        {sport === "tennis" && (
          <>
            <rect x="26" y="21" width="148" height="78" />
            <path d="M26 31h148M26 89h148M64 31v58M136 31v58M64 60h72M26 60h3M174 60h-3" />
            <path d="M100 15v90" strokeWidth="2" strokeDasharray="2.6 1.8" />
          </>
        )}
        {sport === "basketball" && (
          <>
            <rect x="18" y="14" width="164" height="92" />
            <path d="M100 14v92" />
            <circle cx="100" cy="60" r="12" />
            <path d="M18 46h30v28H18M182 46h-30v28h30M48 48a12 12 0 0 1 0 24M152 48a12 12 0 0 0 0 24" />
            <path d="M18 22h12a38 38 0 0 1 0 76H18M182 22h-12a38 38 0 0 0 0 76h12" />
            <circle cx="26" cy="60" r="2.4" />
            <circle cx="174" cy="60" r="2.4" />
          </>
        )}
      </svg>
      <span className="absolute inset-0" style={{ background: floodlight }} />
    </div>
  );
}
