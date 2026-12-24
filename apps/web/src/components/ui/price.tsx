"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import { formatAmount, formatMoney } from "@/lib/format";
import { useMessages } from "@/lib/messages";
import { Digits } from "./digits";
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
  rolling = false,
  className,
}: {
  minor: number;
  currency?: string;
  locale: Locale;
  /** For a total the visitor is changing: its digits roll to the new figure. */
  rolling?: boolean;
  className?: string;
}) {
  const { riyals } = useMessages("common").price;
  const sar = currency === "SAR";
  const figure = sar ? formatAmount(minor, locale) : formatMoney(minor, currency, locale);
  return (
    <bdi dir="ltr" suppressHydrationWarning className={cx("whitespace-nowrap tabular-nums", className)}>
      {sar ? <RiyalSign /> : null}
      {rolling ? <RollingFigure minor={minor} text={figure} /> : figure}
      {/* Not `sr-only`: that is positioned, and prices stand in lists that scroll and under links that cover a card. */}
      {sar ? <span className="-me-px inline-block size-px overflow-hidden">{`\u00a0${riyals}`}</span> : null}
    </bdi>
  );
}

function RollingFigure({ minor, text }: { minor: number; text: string }) {
  const [last, setLast] = useState({ minor, falling: false });
  if (last.minor !== minor) setLast({ minor, falling: minor < last.minor });
  return <Digits text={text} falling={last.falling} />;
}
