import { CardLink } from "@/components/ui/card";
import { MapPinIcon, UsersIcon } from "@/components/ui/icons";
import { Shared } from "@/components/ui/page-transition";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { plural } from "@/lib/text";
import type { PitchSummary } from "../api";
import { pitchPath } from "../domain/booking";
import { PitchArt } from "./PitchArt";

/** Area, with the venue's name first when it is not simply the pitch's own name. */
export function placeOf(pitch: PitchSummary, locale: Locale, t: Dictionary["pitches"]): string {
  const { name, area } = pitch.facility;
  return name[locale] === pitch.name[locale] ? area.name[locale] : `${name[locale]}${t.separator}${area.name[locale]}`;
}

/** "From X per hour, fee included", with the peak price in words when it differs. */
export function PitchPrice({
  pitch,
  locale,
  t,
  size = "text-xl",
}: {
  pitch: PitchSummary;
  locale: Locale;
  t: Dictionary["pitches"];
  size?: string;
}) {
  const { offPeak, peak, currency } = pitch;
  const oneTotal = offPeak.totalMinor === peak.totalMinor;
  return (
    <div className="grid gap-0.5">
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        {oneTotal ? null : <span className="text-sm text-muted">{t.price.from}</span>}
        <Price minor={pitch.fromTotalMinor} currency={currency} locale={locale} className={`font-bold ${size}`} />
        <span className="text-sm text-muted">{t.price.perHour}</span>
      </p>
      <p className="text-sm text-muted">
        {oneTotal ? (
          t.price.samePrice
        ) : (
          <RichText
            text={t.price.peak}
            values={{ total: <Price minor={peak.totalMinor} currency={currency} locale={locale} className="text-text" /> }}
          />
        )}
      </p>
    </div>
  );
}

/** A pitch in a list: the whole card leads to its page. */
export function PitchCard({
  pitch,
  locale,
  t,
  headingLevel = 2,
}: {
  pitch: PitchSummary;
  locale: Locale;
  t: Dictionary["pitches"];
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <CardLink
      href={localePath(locale, pitchPath(pitch.slug))}
      padded={false}
      className="flex h-full flex-col overflow-hidden"
    >
      <Shared name={`pitch-${pitch.slug}`} picture>
        <PitchArt sport={pitch.sport} surface={pitch.surface} className="aspect-[5/2] sm:aspect-[2/1]" />
      </Shared>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="grid gap-1">
          <Heading className="text-lg">{pitch.name[locale]}</Heading>
          <p className="text-sm text-muted">
            {t.sports[pitch.sport]}
            <span aria-hidden="true"> · </span>
            <span className="sr-only">{t.separator}</span>
            {pitch.indoor ? t.covers.indoor : t.covers.outdoor}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <li className="flex items-center gap-1.5">
            <MapPinIcon className="size-4 text-pitch-text" />
            {placeOf(pitch, locale, t)}
          </li>
          <li className="flex items-center gap-1.5">
            <UsersIcon className="size-4 text-pitch-text" />
            {plural(locale, pitch.players, t.playersUpTo)}
          </li>
        </ul>
        <div className="mt-auto border-t border-line-soft pt-3">
          <PitchPrice pitch={pitch} locale={locale} t={t} />
        </div>
      </div>
    </CardLink>
  );
}
