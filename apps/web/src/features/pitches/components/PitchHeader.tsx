import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowStartIcon, MapPinIcon, PitchIcon, UsersIcon } from "@/components/ui/icons";
import { Shared } from "@/components/ui/page-transition";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { plural } from "@/lib/text";
import type { PitchDetail } from "../api";
import { PitchArt } from "./PitchArt";
import { PitchPrice, placeOf } from "./PitchCard";

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-sm text-muted">
      <span className="text-pitch-text">{icon}</span>
      {children}
    </li>
  );
}

/** What the pitch is and what an hour costs, short enough to leave the hours in view. */
export function PitchHeader({ pitch, locale, t }: { pitch: PitchDetail; locale: Locale; t: Dictionary["pitches"] }) {
  const cover = pitch.indoor ? t.covers.indoor : t.covers.outdoor;
  return (
    <header className="grid gap-2 md:gap-5">
      <Link
        href={localePath(locale, "/pitches")}
        transitionTypes={["back"]}
        className="hidden min-h-11 items-center gap-2 justify-self-start text-sm font-bold text-accent-text md:inline-flex"
      >
        <ArrowStartIcon className="size-4" />
        {t.detail.allPitches}
      </Link>
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center md:gap-8">
        <Shared name={`pitch-${pitch.slug}`} picture>
          <PitchArt
            slug={pitch.slug}
            sport={pitch.sport}
            sizes="(min-width: 80rem) 30rem, (min-width: 48rem) 40vw, 94vw"
            className="aspect-[5/2] rounded-card md:aspect-[5/3]"
          />
        </Shared>
        <div className="grid gap-2 md:gap-4">
          <h1 className="text-3xl md:text-4xl">{pitch.name[locale]}</h1>
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
            <Fact icon={<PitchIcon className="size-4" />}>
              {t.sports[pitch.sport]}
              {t.separator}
              {cover}
            </Fact>
            <Fact icon={<MapPinIcon className="size-4" />}>{placeOf(pitch, locale, t)}</Fact>
            <Fact icon={<UsersIcon className="size-4" />}>{plural(locale, pitch.players, t.playersUpTo)}</Fact>
          </ul>
          <PitchPrice pitch={pitch} locale={locale} t={t} size="text-2xl" />
        </div>
      </div>
    </header>
  );
}
