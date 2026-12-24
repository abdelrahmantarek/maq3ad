import Image from "next/image";
import type { CSSProperties } from "react";
import { PitchIcon } from "@/components/ui/icons";
import { cx } from "@/lib/cx";
import type { Sport } from "../api/types";
import { photoOf } from "../domain/photo";

/**
 * The pitch's photograph, or one of its sport where it has none of its own. Decoration: the words
 * next to it say what it shows. Its box needs a ratio or a height; without the picture a mark of
 * a pitch stands in it.
 */
export function PitchArt({
  slug,
  sport,
  sizes = "(min-width: 80rem) 24rem, (min-width: 64rem) 31vw, (min-width: 40rem) 46vw, 94vw",
  className,
}: {
  slug: string;
  sport: Sport;
  /** How wide it is shown, when that is not a card in the list. */
  sizes?: string;
  className?: string;
}) {
  const { src, at } = photoOf(slug, sport);
  return (
    <div className={cx("relative grid place-items-center overflow-hidden bg-accent-soft", className)} aria-hidden="true">
      <PitchIcon className="size-10 text-accent-bright" />
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        quality={70}
        className="object-cover object-(--at)"
        style={{ "--at": at } as CSSProperties}
      />
    </div>
  );
}
