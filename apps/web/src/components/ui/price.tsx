"use client";

import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import { formatAmount, formatMoney } from "@/lib/format";
import { useMessages } from "@/lib/messages";
import { RiyalSign } from "./riyal-sign";

/**
 * An amount in the smallest unit. Always the total the visitor pays, fee included.
 * The sign stands left of the figure in both languages, and the two are isolated, so they
 * read correctly inside Arabic and English text. Any other currency is written out: the
 * riyal's sign never stands next to an amount that is not in riyals.
 */
export function Price({
  minor,
  currency = "SAR",
  locale,
  className,
}: {
  minor: number;
  currency?: string;
  locale: Locale;
  className?: string;
}) {
  const { riyals } = useMessages("common").price;
  const sar = currency === "SAR";
  return (
    <bdi dir="ltr" suppressHydrationWarning className={cx("whitespace-nowrap tabular-nums", className)}>
      {sar ? <RiyalSign /> : null}
      {sar ? formatAmount(minor, locale) : formatMoney(minor, currency, locale)}
      {/* Not `sr-only`: that is positioned, and prices stand in lists that scroll and under links that cover a card. */}
      {sar ? <span className="-me-px inline-block size-px overflow-hidden">{`\u00a0${riyals}`}</span> : null}
    </bdi>
  );
}
