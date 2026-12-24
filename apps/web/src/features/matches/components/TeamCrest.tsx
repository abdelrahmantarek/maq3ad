import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import type { Team } from "../api/types";
import { needsLightText, patternOf, type CrestPattern } from "../domain/crest";

/* A shield: a peak in the middle of its top, a point at its foot. */
const outline = "M24 2.5c5 3 11.5 4.5 19 4.5v18c0 10-7 16.5-19 21C12 41.5 5 35 5 25V7c7.5 0 14-1.5 19-4.5z";

const seconds: Record<CrestPattern, string> = {
  halves: "M24 0h24v48H24z",
  sash: "M0 30 30 0h18v2L2 48H0z",
  hoops: "M0 11h48v9H0zM0 29h48v9H0z",
  chevron: "M0 28 24 12l24 16v20L24 32 0 48z",
};

/** A made-up crest: the team's two colours and its first letter. The name stands next to it. */
export function TeamCrest({ team, locale, className }: { team: Team; locale: Locale; className?: string }) {
  const [first, second] = team.colors;
  const clip = `crest-${team.slug}`;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cx("shrink-0", className ?? "size-8")}>
      <clipPath id={clip}>
        <path d={outline} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path fill={first} d="M0 0h48v48H0z" />
        <path fill={second} d={seconds[patternOf(team.slug)]} />
      </g>
      <circle cx="24" cy="23.5" r="11.5" fill={first} className="stroke-surface" strokeWidth="1.5" />
      <text
        x="24"
        y="23.5"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="15"
        className={cx("font-bold", needsLightText(first) ? "fill-surface" : "fill-text")}
      >
        {[...team.name[locale]][0]}
      </text>
      {/* Pale colours would melt into the paper without it. */}
      <path d={outline} fill="none" className="stroke-line-strong" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
