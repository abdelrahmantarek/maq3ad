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
  beside = false,
}: {
  match: Pick<MatchSummary, "slug" | "home" | "away">;
  locale: Locale;
  /** The word between the names, with its placeholders taken out. */
  versus: string;
  size?: "md" | "lg";
  as?: "h1" | "h2" | "h3";
  entrance?: Entrance;
  /** From laptops up the names stand on the outer sides of the crests, as on a scoreboard. */
  beside?: boolean;
}) {
  return (
    <Heading
      className={cx(
        "grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center sm:gap-6",
        size === "lg" ? "text-xl sm:text-2xl" : "text-lg",
      )}
    >
      <Side team={match.home} shared={`home-${match.slug}`} locale={locale} size={size} beside={beside ? "lg:flex-row-reverse" : undefined} motion={enter(entrance, "start", 1)} />
      <span className="text-sm font-normal text-muted" {...enter(entrance, "pop", 4)}>
        {versus}
      </span>
      <Side team={match.away} shared={`away-${match.slug}`} locale={locale} size={size} beside={beside ? "lg:flex-row" : undefined} motion={enter(entrance, "end", 1)} />
    </Heading>
  );
}

function Side({
  team,
  shared,
  locale,
  size,
  beside,
  motion,
}: {
  team: Team;
  shared: string;
  locale: Locale;
  size: "md" | "lg";
  beside: string | undefined;
  motion: ReturnType<typeof enter>;
}) {
  return (
    <span
      className={cx(
        "flex min-w-0 flex-col items-center gap-1.5 self-start md:gap-3",
        beside && cx("lg:justify-end lg:gap-4 lg:self-center", beside),
      )}
      {...motion}
    >
      <Shared name={shared}>
        <TeamCrest team={team} locale={locale} className={size === "lg" ? "size-14 sm:size-24" : "size-12 sm:size-16"} />
      </Shared>
      <span>{team.name[locale]}</span>
    </span>
  );
}
