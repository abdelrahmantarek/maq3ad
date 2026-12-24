import Link from "next/link";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { SeatMark } from "./brand";

export function Footer({ locale, t }: { locale: Locale; t: Dictionary["common"] }) {
  const groups = [
    {
      title: t.footer.book,
      links: [
        ["/matches", t.nav.matches],
        ["/pitches", t.nav.pitches],
      ],
    },
    {
      title: t.footer.yours,
      links: [
        ["/bookings", t.nav.bookings],
        ["/calendar", t.nav.calendar],
      ],
    },
    {
      title: t.footer.legal,
      links: [
        ["/terms", t.footer.terms],
        ["/privacy", t.footer.privacy],
        ["/cancellation", t.footer.cancellation],
        ["/cookies", t.footer.cookies],
        ["/contact", t.footer.contact],
      ],
    },
  ] as const;

  return (
    <footer
      data-shell="footer"
      className="on-green scallop-t pb-(--mq-bottom-inset)"
    >
      <div className="shell grid gap-7 pt-10 pb-7 md:gap-10 md:pt-16 md:pb-14 lg:grid-cols-[1.4fr_2fr]">
        <div className="grid content-start gap-2 md:gap-3">
          <p className="flex items-center gap-2.5 text-xl font-bold">
            <SeatMark className="size-7 md:size-8" onGreen />
            {t.siteName}
          </p>
          <p className="max-w-72 text-sm text-green-muted">{t.footer.note}</p>
        </div>
        <nav aria-label={t.footer.label} className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 md:gap-y-8">
          {groups.map((group) => (
            <div key={group.title} className="last:col-span-2 sm:last:col-span-1">
              <h2 className="mb-0.5 text-sm md:mb-1.5">{group.title}</h2>
              <ul>
                {group.links.map(([path, label]) => (
                  <li key={path}>
                    <Link
                      href={localePath(locale, path)}
                      className="inline-flex min-h-11 items-center text-sm text-green-muted transition-colors hover:text-green-ink"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
