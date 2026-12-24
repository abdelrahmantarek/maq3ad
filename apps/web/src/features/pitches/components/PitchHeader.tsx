import Link from "next/link";
import { Fragment } from "react";
import { ViewablePicture } from "@/components/media/viewable-picture";
import { ArrowStartIcon, MapPinIcon } from "@/components/ui/icons";
import { Shared } from "@/components/ui/page-transition";
import { Price } from "@/components/ui/price";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { fill, plural } from "@/lib/text";
import type { PitchDetail } from "../api";
import { photoOf } from "../domain/photo";
import { AmenityIcon } from "./AmenityIcon";
import { PitchArt } from "./PitchArt";
import { placeOf } from "./PitchCard";

/** The pitch in its picture, with its name, its place and what an hour costs, and what is there besides the field. */
export function PitchHeader({ pitch, locale, t }: { pitch: PitchDetail; locale: Locale; t: Dictionary["pitches"] }) {
  const name = pitch.name[locale];
  const oneTotal = pitch.offPeak.totalMinor === pitch.peak.totalMinor;
  return (
    <header className="grid gap-3 md:gap-5">
      <Link
        href={localePath(locale, "/pitches")}
        transitionTypes={["back"]}
        className="-mb-2 hidden min-h-11 items-center gap-2 justify-self-start text-sm font-bold text-accent-text md:inline-flex"
      >
        <ArrowStartIcon className="size-4" />
        {t.detail.allPitches}
      </Link>

      <ViewablePicture
        images={[{ src: photoOf(pitch.slug, pitch.sport).src, alt: name }]}
        label={fill(t.detail.viewPicture, { name })}
        className="isolate grid min-h-38 rounded-panel shadow-raised md:min-h-76 lg:min-h-84"
      >
        <Shared name={`pitch-${pitch.slug}`} picture>
          <PitchArt
            slug={pitch.slug}
            sport={pitch.sport}
            sizes="(min-width: 80rem) 76rem, 94vw"
            className="absolute! inset-0 rounded-panel"
          />
        </Shared>
        <div className="relative z-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 self-end rounded-b-panel bg-(image:--mq-shade) bg-size-[100%_200%] bg-bottom p-3 pt-12 text-green-ink pointer-events-none md:p-6 md:pt-24">
          <div className="grid min-w-0 flex-1 basis-32 gap-0.5 md:gap-1">
            <h1 className="text-3xl md:text-4xl">{name}</h1>
            <p className="flex items-start gap-1 text-sm text-green-muted md:text-base">
              <MapPinIcon className="mt-[0.2em] size-3.5 md:size-4.5" />
              <Facts t={t} facts={[placeOf(pitch, locale, t), t.sports[pitch.sport]]} />
            </p>
            <p className="text-sm text-green-muted md:text-base">
              <Facts
                t={t}
                facts={[pitch.indoor ? t.covers.indoor : t.covers.outdoor, plural(locale, pitch.players, t.playersUpTo)]}
              />
            </p>
          </div>
          <p className="grid max-w-32 justify-items-center rounded-control bg-surface px-3 py-1.5 text-center text-xs leading-tight text-balance text-muted shadow-raised md:max-w-none md:px-5 md:py-2.5">
            <span className="flex items-baseline gap-1">
              {oneTotal ? null : t.price.from}
              <Price minor={pitch.fromTotalMinor} currency={pitch.currency} locale={locale} className="text-xl font-bold text-success md:text-2xl" />
            </span>
            {t.price.perHourShort}
          </p>
        </div>
      </ViewablePicture>

      {pitch.facility.amenities.length > 0 ? (
        <ul
          aria-label={t.detail.amenities}
          className="grid grid-cols-[repeat(auto-fit,minmax(3.5rem,1fr))] gap-1 text-center text-xs font-bold md:flex md:flex-wrap md:gap-x-8 md:gap-y-3 md:text-sm"
        >
          {pitch.facility.amenities.map((amenity) => (
            <li key={amenity} className="grid content-start justify-items-center gap-1 leading-tight md:flex md:items-center md:gap-2.5">
              <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-green md:size-12">
                <AmenityIcon amenity={amenity} className="size-4.5 md:size-5.5" />
              </span>
              {t.amenities[amenity]}
            </li>
          ))}
        </ul>
      ) : null}
    </header>
  );
}

/** Facts on one line, a dot between them. A line that is too long breaks between two, not inside one. */
function Facts({ facts, t }: { facts: string[]; t: Dictionary["pitches"] }) {
  return (
    <span>
      {facts.map((fact, index) => (
        <Fragment key={fact}>
          {index > 0 ? (
            <>
              <span aria-hidden="true"> · </span>
              <span className="sr-only">{t.separator}</span>
            </>
          ) : null}
          <span className="inline-block">{fact}</span>
        </Fragment>
      ))}
    </span>
  );
}
