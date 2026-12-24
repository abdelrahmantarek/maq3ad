import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import type { Team } from "../api/types";
import { crestColor } from "../domain/crest";

/** A team's mark: its first letter in its own colour, in a ring of the same. The name stands next to it. */
export function TeamCrest({ team, locale, className }: { team: Team; locale: Locale; className?: string }) {
  const color = crestColor(team.colors);
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cx("shrink-0", className ?? "size-8")}>
      <circle cx="24" cy="24" r="24" className="fill-surface" />
      <circle cx="24" cy="24" r="23.2" fill={color} fillOpacity="0.08" stroke={color} strokeOpacity="0.4" strokeWidth="1.6" />
      <text x="24" y="24" textAnchor="middle" dominantBaseline="central" fontSize="19" fill={color} className="font-bold">
        {[...team.name[locale]][0]}
      </text>
    </svg>
  );
}
