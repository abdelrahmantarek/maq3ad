import type { ReactNode } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { Price } from "@/components/ui/price";
import { formatLocale, type Dictionary, type Locale } from "@/i18n";
import { formatNumber } from "@/lib/format";
import { fill, plural } from "@/lib/text";
import type { PitchDetail } from "../api";
import { clockLabel, describePeak, groupOpeningHours, weekdayName, type PeakPeriod } from "../domain/hours";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid content-start gap-3 border-t border-line-soft pt-5">
      <h3 className="text-lg">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Everything about the pitch that does not change with the day: read after the hours. */
export function PitchInfo({ pitch, locale, t }: { pitch: PitchDetail; locale: Locale; t: Dictionary["pitches"] }) {
  const tag = formatLocale[locale];
  const list = new Intl.ListFormat(tag, { type: "conjunction" });
  const time = (value: string) =>
    value === "24:00" || value === "00:00" ? t.detail.midnight : clockLabel(value, tag);
  const days = (weekdays: number[]) => {
    if (weekdays.length === 7) return t.detail.everyDay;
    const names = weekdays.map((day) => weekdayName(day, tag));
    return list.format(names);
  };
  const peakText = (period: PeakPeriod) => {
    const values = { days: days(period.weekdays), from: time(period.from), to: time(period.to) };
    if (period.allDay) return fill(t.detail.peakAllDay, values);
    return fill(period.everyDay ? t.detail.peakEveryDay : t.detail.peakSomeDays, values);
  };
  const samePrice = pitch.offPeak.totalMinor === pitch.peak.totalMinor;
  const { policy } = pitch;

  return (
    <section className="grid gap-5 text-sm">
      <div className="grid gap-2">
        <h2 className="text-2xl">{t.detail.about}</h2>
        <p className="max-w-prose text-base text-muted">{pitch.description[locale]}</p>
      </div>
      <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2">
        <Block title={t.detail.facts}>
          <dl className="grid gap-2">
            <Row label={t.detail.sport}>{t.sports[pitch.sport]}</Row>
            <Row label={t.detail.surface}>{t.surfaces[pitch.surface]}</Row>
            <Row label={t.detail.cover}>{pitch.indoor ? t.covers.indoor : t.covers.outdoor}</Row>
            <Row label={t.detail.players}>{plural(locale, pitch.players, t.playersUpTo)}</Row>
            <Row label={t.detail.address}>{pitch.facility.address[locale]}</Row>
          </dl>
        </Block>

        <Block title={t.detail.openingHours}>
          <dl className="grid gap-2">
            {groupOpeningHours(pitch.openingHours).map((group) => (
              <Row key={group.weekdays[0]} label={days(group.weekdays)}>
                {group.opens && group.closes
                  ? fill(t.summary.period, { from: time(group.opens), to: time(group.closes) })
                  : t.detail.closed}
              </Row>
            ))}
          </dl>
        </Block>

        <Block title={t.detail.prices}>
          <dl className="grid gap-2">
            <Row label={samePrice ? t.price.samePrice : t.detail.offPeak}>
              <Price minor={pitch.offPeak.totalMinor} currency={pitch.currency} locale={locale} className="font-bold" />
            </Row>
            {samePrice ? null : (
              <Row label={t.detail.peak}>
                <Price minor={pitch.peak.totalMinor} currency={pitch.currency} locale={locale} className="font-bold" />
              </Row>
            )}
          </dl>
          {samePrice ? null : (
            <ul className="grid gap-1 text-muted">
              {describePeak(pitch.peakRules, pitch.openingHours).map((period, index) => (
                <li key={index}>{peakText(period)}</li>
              ))}
            </ul>
          )}
          <p className="text-muted">{fill(t.detail.feeIncluded, { fee: formatNumber(pitch.feeRatePercent, locale) })}</p>
        </Block>

        <Block title={t.detail.policy}>
          <ul className="grid gap-2 text-muted">
            <li>{fill(t.detail.policyCancel, { hours: formatNumber(policy.cancelUntilHoursBefore, locale) })}</li>
            <li>{fill(t.detail.policyMax, { hours: formatNumber(pitch.maxSlots, locale) })}</li>
            <li>{fill(t.detail.policyHold, { minutes: formatNumber(policy.holdMinutes, locale) })}</li>
          </ul>
        </Block>

        {pitch.facility.amenities.length > 0 ? (
          <Block title={t.detail.amenities}>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {pitch.facility.amenities.map((amenity) => (
                <li key={amenity} className="flex items-center gap-1.5">
                  <CheckIcon className="size-4 text-pitch-text" />
                  {t.amenities[amenity]}
                </li>
              ))}
            </ul>
          </Block>
        ) : null}
      </div>
    </section>
  );
}
