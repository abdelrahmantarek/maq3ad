import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import { formatMoney } from "@/lib/format";

/**
 * An amount in the smallest unit. Always the total the visitor pays, fee included.
 * The figure is isolated, so it reads correctly inside Arabic and English text.
 */
export function Price({
  minor,
  currency = "EGP",
  locale,
  className,
}: {
  minor: number;
  currency?: string;
  locale: Locale;
  className?: string;
}) {
  return (
    <bdi dir="ltr" suppressHydrationWarning className={cx("whitespace-nowrap tabular-nums", className)}>
      {formatMoney(minor, currency, locale)}
    </bdi>
  );
}
