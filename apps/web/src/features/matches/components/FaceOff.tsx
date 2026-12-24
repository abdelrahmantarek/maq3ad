import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import type { MatchSummary, Team } from "../api/types";
import { TeamCrest } from "./TeamCrest";

/** The two teams facing each other, as the title of a page or a part of one. */
export function FaceOff({
  match,
  locale,
  versus,
  size = "lg",
  as: Heading = "h1",
}: {
  match: Pick<MatchSummary, "home" | "away">;
  locale: Locale;
  /** The word between the names, with its placeholders taken out. */
  versus: string;
  size?: "md" | "lg";
  as?: "h1" | "h2" | "h3";
}) {
  return (
    <Heading
      className={cx(
        "grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center sm:gap-6",
        size === "lg" ? "text-xl sm:text-2xl" : "text-lg",
      )}
    >
      <Side team={match.home} locale={locale} size={size} />
      <span className="text-sm font-normal text-muted">{versus}</span>
      <Side team={match.away} locale={locale} size={size} />
    </Heading>
  );
}

function Side({ team, locale, size }: { team: Team; locale: Locale; size: "md" | "lg" }) {
  return (
    <span className="grid min-w-0 content-start justify-items-center gap-3 self-start">
      <TeamCrest team={team} locale={locale} className={size === "lg" ? "size-14 sm:size-24" : "size-12 sm:size-16"} />
      <span>{team.name[locale]}</span>
    </span>
  );
}
