"use client";

import type { ReactNode } from "react";
import { Price } from "@/components/ui/price";
import { useLocale, useMessages } from "@/lib/messages";

export type Pricing = { subtotalMinor: number; feesMinor: number; totalMinor: number; currency: string };

export type PriceLine = {
  key: string;
  label: ReactNode;
  /** Secondary text under the label: block and row, or the hour. */
  detail?: ReactNode;
  /** The line's total, fee included, as the API sent it. */
  totalMinor: number;
};

/**
 * What is being paid for. Every figure comes from the API and nothing is added up here.
 * Lines and total include the fee; the split is a secondary line.
 */
export function PriceSummary({ lines, pricing, title }: { lines: readonly PriceLine[]; pricing: Pricing; title?: ReactNode }) {
  const t = useMessages("common").price;
  const locale = useLocale();
  const { currency } = pricing;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{title ?? t.summary}</h2>
      <ul className="grid divide-y divide-line-soft">
        {lines.map((line) => (
          <li key={line.key} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
            <span className="grid">
              <span>{line.label}</span>
              {line.detail ? <span className="text-sm text-muted">{line.detail}</span> : null}
            </span>
            <Price minor={line.totalMinor} currency={currency} locale={locale} />
          </li>
        ))}
      </ul>
      <dl className="grid gap-1 border-t border-line pt-3">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-bold">{t.total}</dt>
          <dd className="text-xl font-bold">
            <Price minor={pricing.totalMinor} currency={currency} locale={locale} />
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4 text-xs text-muted">
          <dt>
            {t.subtotal} <Price minor={pricing.subtotalMinor} currency={currency} locale={locale} />
          </dt>
          <dd>
            {t.fees} <Price minor={pricing.feesMinor} currency={currency} locale={locale} />
          </dd>
        </div>
      </dl>
    </section>
  );
}
