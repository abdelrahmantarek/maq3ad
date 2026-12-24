import Image, { type StaticImageData } from "next/image";
import basketballWood from "@/assets/pitches/basketball-wood.jpg";
import football5Turf from "@/assets/pitches/football5-turf.jpg";
import football7Turf from "@/assets/pitches/football7-turf.jpg";
import padelTurf from "@/assets/pitches/padel-turf.jpg";
import tennisClay from "@/assets/pitches/tennis-clay.jpg";
import tennisHard from "@/assets/pitches/tennis-hard.jpg";
import { cx } from "@/lib/cx";
import type { Sport, Surface } from "../api/types";

/** The first is the sport's usual floor, and stands in for a floor nobody drew. */
const pictures: Record<Sport, Partial<Record<Surface, StaticImageData>> & { usual: StaticImageData }> = {
  football5: { usual: football5Turf },
  football7: { usual: football7Turf },
  padel: { usual: padelTurf },
  tennis: { usual: tennisHard, clay: tennisClay },
  basketball: { usual: basketballWood },
};

/**
 * What such a pitch looks like, from our own 3D scene. It shows the sport and the floor, not the
 * venue itself, so it is decoration: the words next to it say both. Its box needs a ratio.
 */
export function PitchArt({
  sport,
  surface,
  sizes = "(min-width: 80rem) 24rem, (min-width: 64rem) 31vw, (min-width: 40rem) 46vw, 94vw",
  className,
}: {
  sport: Sport;
  surface: Surface;
  /** How wide it is shown, when that is not a card in the list. */
  sizes?: string;
  className?: string;
}) {
  const picture = pictures[sport][surface] ?? pictures[sport].usual;
  return (
    <div className={cx("relative overflow-hidden bg-surface-3", className)} aria-hidden="true">
      <Image src={picture} alt="" fill sizes={sizes} quality={70} className="object-cover" />
    </div>
  );
}
