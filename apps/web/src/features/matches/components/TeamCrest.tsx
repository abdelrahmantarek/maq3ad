import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import type { Team } from "../api/types";
import { crests } from "../crests";
import { crestColor } from "../domain/crest";

/** A team's badge. Its name stands next to it, so the picture itself says nothing to a screen reader. */
export function TeamCrest({ team, locale, className }: { team: Team; locale: Locale; className?: string }) {
  const size = cx("shrink-0", className ?? "size-8");
  const crest = crests[team.slug];
  if (crest) {
    // A drawing of one or two kilobytes is sharp at every size: there is nothing to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={crest.src} width={64} height={64} alt="" decoding="async" draggable={false} className={size} />;
  }
  const color = crestColor(team.colors);
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={size}>
      <path
        d="M32 1.500C39.500 5.600 49 7 58.500 6v26.500c0 14-11 23.500-26.500 30C16.500 56 5.500 46.500 5.500 32.500V6C15 7 24.500 5.600 32 1.500Z"
        fill={color}
      />
      <path
        d="M32 6.600C38.800 9.900 46.600 11.200 54.300 10.700v21.800c0 11.500-8.900 19.500-22.300 25.400C18.600 52 9.700 44 9.700 32.500V10.700C17.400 11.200 25.200 9.900 32 6.600Z"
        className="fill-surface"
      />
      <text x="32" y="32" textAnchor="middle" dominantBaseline="central" fontSize="24" fill={color} className="font-bold">
        {[...team.name[locale]][0]}
      </text>
    </svg>
  );
}
