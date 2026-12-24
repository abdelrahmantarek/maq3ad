import type { CSSProperties } from "react";
import { Shared } from "@/components/ui/page-transition";
import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import type { MatchSummary, Team } from "../api/types";
import { TeamCrest } from "./TeamCrest";

type Entrance = "load" | "reveal";

/** The attributes of one piece of an entrance: how it comes in and its turn (styles/motion.css). */
const enter = (entrance: Entrance | undefined, kind: "start" | "end" | "pop", turn: number) =>
  entrance ? { [`data-${entrance}`]: kind, style: { "--i": turn, "--d": turn } as CSSProperties } : {};

/**
 * The two teams facing each other, as the title of a page or a part of one. With an
 * `entrance` the teams walk on from their own sides: "load" when the page opens with them,
 * "reveal" when they are scrolled to. From a card of the same match the crests travel here.
 */
export function FaceOff({
  match,
  locale,
  versus,
  size = "lg",
  as: Heading = "h1",
  entrance,
}: {
  match: Pick<MatchSummary, "slug" | "home" | "away">;
  locale: Locale;
  /** The word between the names, with its placeholders taken out. */
  versus: string;
  /** sm: in a card of a list. md: the next match. lg: the match's own page. */
  size?: "sm" | "md" | "lg";
  as?: "h1" | "h2" | "h3" | "p";
  entrance?: Entrance;
}) {
  const look = sizes[size];
  return (
    <Heading className={cx("grid grid-cols-[1fr_auto_1fr] items-start justify-center gap-1.5 text-center md:gap-2", look.text)}>
      <Side team={match.home} shared={`home-${match.slug}`} locale={locale} crest={look.crest} motion={enter(entrance, "start", 1)} />
      {/* As tall as a crest, so that the word stands between the crests and not between the names. */}
      <span className={cx("grid place-items-center", look.versus)} {...enter(entrance, "pop", 4)}>
        <span className="grid size-6.5 place-items-center rounded-full bg-surface-2 text-xs font-bold text-muted md:size-10.5">
          {versus}
        </span>
      </span>
      <Side team={match.away} shared={`away-${match.slug}`} locale={locale} crest={look.crest} motion={enter(entrance, "end", 1)} />
    </Heading>
  );
}

const sizes = {
  sm: { text: "text-base", crest: "size-9 md:size-15", versus: "h-9 md:h-15" },
  md: { text: "text-lg md:text-xl", crest: "size-11 md:size-20", versus: "h-11 md:h-20" },
  lg: { text: "text-xl md:text-2xl", crest: "size-13 md:size-24", versus: "h-13 md:h-24" },
};

function Side({
  team,
  shared,
  locale,
  crest,
  motion,
}: {
  team: Team;
  shared: string;
  locale: Locale;
  crest: string;
  motion: ReturnType<typeof enter>;
}) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1 leading-snug md:gap-2.5" {...motion}>
      <Shared name={shared}>
        <TeamCrest team={team} locale={locale} className={crest} />
      </Shared>
      <span className="max-w-full">{team.name[locale]}</span>
    </span>
  );
}
