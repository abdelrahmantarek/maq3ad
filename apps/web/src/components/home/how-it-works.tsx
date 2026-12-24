import type { CSSProperties } from "react";
import { Section } from "@/components/ui/page";
import type { Dictionary, Locale } from "@/i18n";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { statedRules } from "@/lib/legal";
import { fill } from "@/lib/text";

/**
 * The four steps as a row of numbered seats; the last one, the booked one, is lit. Scrolling
 * to them lights the rule under each seat in turn, and then the seat (styles/motion.css).
 */
export function HowItWorks({ locale, t }: { locale: Locale; t: Dictionary["home"]["how"] }) {
  const values = { holdMinutes: formatNumber(statedRules.holdMinutes, locale) };
  return (
    <Section id="how" title={t.title} reveal>
      <ol role="list" className="grid gap-7 md:grid-cols-2 md:gap-x-8 md:gap-y-10 lg:grid-cols-4">
        {t.steps.map((step, index) => (
          <li
            key={index}
            className="grid grid-cols-[auto_1fr] gap-x-4 lg:block"
            data-reveal="up"
            style={{ "--i": index } as CSSProperties}
          >
            <div className="mq-step-rule lg:mb-5 lg:border-b-4 lg:border-surface-2">
              <NumberedSeat number={formatNumber(index + 1, locale)} lit={index === t.steps.length - 1} />
            </div>
            <div className="grid content-start gap-1">
              <h3 className="text-lg">{fill(step.title, values)}</h3>
              <p className="max-w-88 text-sm text-muted">{fill(step.text, values)}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function NumberedSeat({ number, lit }: { number: string; lit: boolean }) {
  return (
    <svg
      viewBox="0 0 56 58"
      aria-hidden="true"
      focusable="false"
      className={cx("w-14 lg:w-18", lit && "mq-step-lit")}
    >
      <path
        d="M11 36V13a9 9 0 0 1 9-9h16a9 9 0 0 1 9 9v23z"
        className={lit ? "fill-accent-hover" : "fill-surface-3"}
      />
      <path
        d="M3 29a3.5 3.5 0 0 1 7 0v8h36v-8a3.5 3.5 0 0 1 7 0v11a8 8 0 0 1-8 8H11a8 8 0 0 1-8-8z"
        className={lit ? "fill-accent" : "fill-surface-2"}
      />
      <path d="M12 48h5v10h-5zM39 48h5v10h-5z" className={lit ? "fill-accent" : "fill-surface-2"} />
      <text
        x="28"
        y="27"
        textAnchor="middle"
        className={cx("text-[1.125rem] font-bold", lit ? "fill-accent-ink" : "fill-text")}
      >
        {number}
      </text>
    </svg>
  );
}
