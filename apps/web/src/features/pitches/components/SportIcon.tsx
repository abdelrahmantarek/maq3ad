import { BallIcon, BasketballIcon, PitchIcon, RacketIcon, TennisIcon, type IconProps } from "@/components/ui/icons";
import type { Sport } from "../api/types";

const icons = {
  all: PitchIcon,
  football5: BallIcon,
  football7: BallIcon,
  padel: RacketIcon,
  tennis: TennisIcon,
  basketball: BasketballIcon,
} satisfies Record<Sport | "all", unknown>;

/** The mark of a sport, or of all of them. */
export function SportIcon({ sport, ...rest }: IconProps & { sport: Sport | "all" }) {
  const Icon = icons[sport];
  return <Icon {...rest} />;
}
