import Link from "next/link";
import { SeatIcon } from "@/components/ui/icons";
import type { Locale } from "@/i18n";
import { cx } from "@/lib/cx";
import { localePath } from "@/lib/routes";

/** The site's mark: a white seat on a teal tile. */
export function SeatMark({ className = "size-9 rounded-[0.6875rem]" }: { className?: string }) {
  return (
    <span className={cx("action grid shrink-0 place-items-center shadow-action", className)}>
      <SeatIcon className="size-[58%] stroke-2" />
    </span>
  );
}

/** Mark, name and, where there is room, the line under it. */
export function Brand({ locale, name, line }: { locale: Locale; name: string; line: string }) {
  return (
    <Link
      href={localePath(locale)}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control text-green md:gap-3"
    >
      <SeatMark className="size-7.5 rounded-[0.5625rem] md:size-12 md:rounded-control" />
      <span className="grid">
        <span className="text-xl leading-tight font-bold @max-[17.75rem]:sr-only md:leading-tight md:@max-[42rem]:sr-only @min-[58rem]:text-2xl">
          {name}
        </span>
        <span className="hidden text-xs leading-snug text-muted @min-[25rem]:max-md:block md:@min-[62rem]:block">{line}</span>
      </span>
    </Link>
  );
}
