import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { CalendarIcon, ClockIcon, MapPinIcon, PitchIcon, RefreshIcon, TagIcon, UsersIcon } from "@/components/ui/icons";
import { sectionTitle } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { formatLocale, type Dictionary, type Locale } from "@/i18n";
import { formatNumber } from "@/lib/format";
import { fill, plural } from "@/lib/text";
import type { PitchDetail } from "../api";
import { clockLabel, describePeak, groupOpeningHours, weekdayName, type PeakPeriod } from "../domain/hours";

/** One fact in the card: its mark, what it is about, and what is so. */
function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-t border-dashed border-line py-2.5 first:border-t-0 md:gap-4 md:py-4 md:first:col-span-full">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-green md:size-12 *:size-4.5 md:*:size-5.5">
        {icon}
      </span>
      <div className="grid min-h-9 min-w-0 content-center gap-0.5 md:min-h-12">
        <dt className="text-xs text-muted md:text-sm">{label}</dt>
        {children}
      </div>
    </div>
  );
}

const value = "font-bold text-balance";
const more = "text-xs text-muted md:text-sm";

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

  const amount = (minor: number) => <Price minor={minor} currency={pitch.currency} locale={locale} />;

  return (
    <section className="grid gap-2.5 md:gap-5">
      <h2 className={sectionTitle}>{t.detail.about}</h2>
      <p className="max-w-prose text-muted">{pitch.description[locale]}</p>
      <Card className="py-1! md:px-6! md:py-2!">
        <dl className="grid md:grid-cols-2 md:gap-x-10">
          <Row icon={<TagIcon />} label={t.detail.price}>
            <dd className={value}>
              {samePrice ? (
                amount(pitch.offPeak.totalMinor)
              ) : (
                <RichText
                  text={t.detail.priceAndPeak}
                  values={{ price: amount(pitch.offPeak.totalMinor), peak: amount(pitch.peak.totalMinor) }}
                />
              )}
            </dd>
            {samePrice ? (
              <dd className={more}>{t.price.samePrice}</dd>
            ) : (
              describePeak(pitch.peakRules, pitch.openingHours).map((period, index) => (
                <dd key={index} className={more}>
                  {fill(t.detail.peakTimes, { times: peakText(period) })}
                </dd>
              ))
            )}
            <dd className={more}>{fill(t.detail.feeIncluded, { fee: formatNumber(pitch.feeRatePercent, locale) })}</dd>
          </Row>
          <Row icon={<ClockIcon />} label={t.detail.openingHours}>
            {groupOpeningHours(pitch.openingHours).map((group) => (
              <dd key={group.weekdays[0]} className={value}>
                {days(group.weekdays)}
                {t.detail.colon}{" "}
                {group.opens && group.closes
                  ? fill(t.summary.period, { from: time(group.opens), to: time(group.closes) })
                  : t.detail.closed}
              </dd>
            ))}
          </Row>
          <Row icon={<UsersIcon />} label={t.detail.players}>
            <dd className={value}>{plural(locale, pitch.players, t.playersUpTo)}</dd>
          </Row>
          <Row icon={<PitchIcon />} label={t.detail.surface}>
            <dd className={value}>
              {t.surfaces[pitch.surface]}
              {t.separator}
              {pitch.indoor ? t.covers.indoor : t.covers.outdoor}
            </dd>
          </Row>
          <Row icon={<MapPinIcon />} label={t.detail.address}>
            <dd className={value}>{pitch.facility.address[locale]}</dd>
          </Row>
          <Row icon={<RefreshIcon />} label={t.detail.policyCancelLabel}>
            <dd className={value}>
              {fill(t.detail.policyCancel, { hours: formatNumber(policy.cancelUntilHoursBefore, locale) })}
            </dd>
          </Row>
          <Row icon={<CalendarIcon />} label={t.detail.policy}>
            <dd className={value}>{fill(t.detail.policyMax, { hours: formatNumber(pitch.maxSlots, locale) })}</dd>
            <dd className={more}>{fill(t.detail.policyHold, { minutes: formatNumber(policy.holdMinutes, locale) })}</dd>
          </Row>
        </dl>
      </Card>
    </section>
  );
}
