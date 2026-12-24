import type { Locale } from "@/i18n/config";
import { zoneName } from "@/i18n/zones";
import { formatInstant, type DateStyle } from "@/lib/format";

/**
 * An instant shown on the clock of the place it happens in, never the device's.
 * `showZone` adds "Riyadh time", for deadlines and anything contractual.
 */
export function DateTime({
  iso,
  timeZone,
  locale,
  format = "dateTime",
  showZone = false,
  className,
}: {
  iso: string;
  timeZone: string;
  locale: Locale;
  format?: DateStyle;
  showZone?: boolean;
  className?: string;
}) {
  return (
    <time dateTime={iso} suppressHydrationWarning className={className}>
      {formatInstant(iso, timeZone, locale, format)}
      {showZone ? ` ${zoneName(timeZone, locale)}` : null}
    </time>
  );
}
