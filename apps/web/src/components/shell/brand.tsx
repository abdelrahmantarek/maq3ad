import Link from "next/link";
import type { Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { LogoName, LogoTile } from "./logo";

/** The logo as the way home: the tile, the name where it fits and, with room to spare, the line under it. */
export function Brand({ locale, name, line }: { locale: Locale; name: string; line: string }) {
  return (
    <Link
      href={localePath(locale)}
      data-site-bar=""
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control text-green md:gap-3"
    >
      <LogoTile className="size-7.5 rounded-[0.5625rem] md:size-12 md:rounded-control" />
      <span className="sr-only">{name}</span>
      <span className="grid gap-0.5 @max-[17.75rem]:hidden md:@max-[42rem]:hidden">
        <LogoName className="h-5 md:h-7" />
        <span className="hidden text-xs leading-snug text-muted md:@min-[62rem]:block">{line}</span>
      </span>
    </Link>
  );
}
