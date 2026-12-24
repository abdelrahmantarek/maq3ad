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
  size?: "md" | "lg";
  as?: "h1" | "h2" | "h3";
  entrance?: Entrance;
}) {
  return (
    <Heading
      className={cx(
        "grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center sm:gap-6",
        size === "lg" ? "text-xl sm:text-2xl" : "text-lg",
      )}
    >
      <Side team={match.home} shared={`home-${match.slug}`} locale={locale} size={size} motion={enter(entrance, "start", 1)} />
      <span className="text-sm font-normal text-muted" {...enter(entrance, "pop", 4)}>
        {versus}
      </span>
      <Side team={match.away} shared={`away-${match.slug}`} locale={locale} size={size} motion={enter(entrance, "end", 1)} />
    </Heading>
  );
}

function Side({
  team,
  shared,
  locale,
  size,
  motion,
}: {
  team: Team;
  shared: string;
  locale: Locale;
  size: "md" | "lg";
  motion: ReturnType<typeof enter>;
}) {
  return (
    <span className="grid min-w-0 content-start justify-items-center gap-3 self-start" {...motion}>
      <Shared name={shared}>
        <TeamCrest team={team} locale={locale} className={size === "lg" ? "size-16 sm:size-24" : "size-14 sm:size-16"} />
      </Shared>
      <span>{team.name[locale]}</span>
    </span>
  );
}
