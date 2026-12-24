import Link from "next/link";
import type { Locale } from "@/i18n";
import { cx } from "@/lib/cx";
import { localePath } from "@/lib/routes";

/** The booked seat: the front of the chair the 3D stadium is built from. Its frame is green, or white on green. */
export function SeatMark({ className = "size-8", onGreen = false }: { className?: string; onGreen?: boolean }) {
  const frame = onGreen ? "fill-green-ink" : "fill-green";
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      <path d="M9 17.5V8.5A5.5 5.5 0 0 1 14.5 3h3A5.5 5.5 0 0 1 23 8.5v9z" className="fill-accent-bright" />
      <path
        d="M3.5 14.5a2 2 0 0 1 4 0V19h17v-4.5a2 2 0 0 1 4 0v8a3.5 3.5 0 0 1-3.5 3.5H7a3.5 3.5 0 0 1-3.5-3.5z"
        className={frame}
      />
      <path d="M8 26h3v3H8zM21 26h3v3h-3z" className={frame} />
    </svg>
  );
}

export function Brand({ locale, name }: { locale: Locale; name: string }) {
  return (
    <Link
      href={localePath(locale)}
      className="-ms-1 inline-flex min-h-11 items-center gap-2 rounded-control px-1 text-xl font-bold text-green"
    >
      <SeatMark className="size-7 md:size-8" />
      <span className="@max-[17.75rem]:sr-only md:@max-[40rem]:sr-only">{name}</span>
    </Link>
  );
}
