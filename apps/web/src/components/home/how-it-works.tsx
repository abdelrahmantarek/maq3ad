import type { CSSProperties, ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { PitchIcon, TagIcon, TicketIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/page";
import type { Dictionary, Locale } from "@/i18n";
import { formatNumber } from "@/lib/format";
import { statedRules } from "@/lib/legal";
import { fill } from "@/lib/text";

type Texts = Dictionary["home"]["how"];

const place = (index: number) => ({ "data-reveal": "up", style: { "--i": index } as CSSProperties });

/** The steps of each kind of booking in a card of its own, then what holds for both. */
export function HowItWorks({ locale, t }: { locale: Locale; t: Texts }) {
  const values = {
    holdMinutes: formatNumber(statedRules.holdMinutes, locale),
    ticketHours: formatNumber(statedRules.ticketCancelHours, locale),
    pitchHours: formatNumber(statedRules.pitchCancelHours, locale),
  };
  const icons: Record<keyof Texts["rules"], ReactNode> = {
    tickets: <TicketIcon />,
    pitches: <PitchIcon />,
    fees: <TagIcon />,
  };
  return (
    <Section id="how" title={t.title} reveal>
      <div className="grid gap-2.5 md:gap-5">
        <div className="grid gap-2.5 md:grid-cols-2 md:gap-5">
          {[t.seat, t.pitch].map((way, index) => (
            <div key={index} className="grid" {...place(index)}>
              <Card>
                <h3 className="text-lg text-green">{way.title}</h3>
                <ol role="list" className="mt-1 grid divide-y divide-dashed divide-line">
                  {way.steps.map((step, number) => (
                    <li key={number} className="flex gap-2.5 py-2.5 last:pb-0 md:gap-3.5 md:py-3.5">
                      <span
                        aria-hidden="true"
                        className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-green md:size-8.5 md:text-base"
                      >
                        {formatNumber(number + 1, locale)}
                      </span>
                      <div className="grid gap-0.5">
                        <h4 className="text-base">{fill(step.title, values)}</h4>
                        <p className="text-sm text-muted">{fill(step.text, values)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          ))}
        </div>
        <div {...place(2)}>
          <Card padded={false} className="px-3 md:px-5">
            <ul className="grid divide-dashed divide-line max-lg:divide-y lg:grid-cols-3 lg:divide-x">
              {(Object.keys(icons) as (keyof typeof icons)[]).map((rule) => (
                <li key={rule} className="flex gap-2.5 py-2.5 md:gap-3.5 md:py-4 lg:px-5 lg:py-6 lg:first:ps-0 lg:last:pe-0">
                  <span
                    aria-hidden="true"
                    className="grid size-7.5 shrink-0 place-items-center rounded-full bg-accent-soft text-green md:size-10.5 [&_svg]:size-4 md:[&_svg]:size-5"
                  >
                    {icons[rule]}
                  </span>
                  <div className="grid content-start gap-0.5">
                    <h3 className="text-base">{t.rules[rule].title}</h3>
                    <p className="text-sm text-muted">{fill(t.rules[rule].text, values)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Section>
  );
}
