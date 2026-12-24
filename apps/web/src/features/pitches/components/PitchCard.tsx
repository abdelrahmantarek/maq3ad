import { Badge } from "@/components/ui/badge";
import { CardLink } from "@/components/ui/card";
import { ChevronEndIcon } from "@/components/ui/icons";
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
        <Price minor={pitch.fromTotalMinor} currency={currency} locale={locale} className={`font-bold text-success ${size}`} />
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

/** A pitch in a list: its picture, what and where it is, and the least an hour costs. The whole card leads to its page. */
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
  const oneTotal = pitch.offPeak.totalMinor === pitch.peak.totalMinor;
  return (
    <CardLink
      href={localePath(locale, pitchPath(pitch.slug))}
      padded={false}
      className="flex h-full flex-col overflow-clip"
    >
      <Shared name={`pitch-${pitch.slug}`} picture>
        <PitchArt slug={pitch.slug} sport={pitch.sport} className="h-28 md:h-44" />
      </Shared>
      <div className="flex flex-1 flex-col gap-0.5 p-3 pt-2.5 md:gap-1 md:px-5 md:pt-4 md:pb-4.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <Heading className="text-lg md:text-xl">{pitch.name[locale]}</Heading>
          <Badge>{t.sports[pitch.sport]}</Badge>
        </div>
        <p className="text-sm text-muted">
          {pitch.indoor ? t.covers.indoor : t.covers.outdoor}
          <span aria-hidden="true"> · </span>
          <span className="sr-only">{t.separator}</span>
          {plural(locale, pitch.players, t.playersUpTo)}
          <br />
          {placeOf(pitch, locale, t)}
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1.5">
          <p className="text-xs text-muted md:text-sm">
            {oneTotal ? null : `${t.price.from} `}
            <Price
              minor={pitch.fromTotalMinor}
              currency={pitch.currency}
              locale={locale}
              className="text-xl font-bold text-success"
            />{" "}
            {t.price.perHourShort}
          </p>
          <span className="ms-auto inline-flex items-center gap-1 text-sm font-bold text-green">
            {t.card.book}
            <ChevronEndIcon className="size-3.5 md:size-4 transition-transform duration-(--mq-base) group-hover:translate-x-[calc(0.1875rem*var(--mq-dir))]" />
          </span>
        </div>
      </div>
    </CardLink>
  );
}
