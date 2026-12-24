import Link from "next/link";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { LanguageSwitch } from "./language-switch";
import { LogoName, LogoTile } from "./logo";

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
    <footer data-shell="footer" className="pb-(--mq-bottom-inset)">
      <div className="shell">
        <div className="grid gap-6 border-t border-line pt-7 pb-8 md:gap-10 md:pt-12 md:pb-14 lg:grid-cols-[1.3fr_2fr]">
          <div className="grid content-start gap-2.5 md:gap-3">
            <p className="flex items-center gap-2.5 text-green">
              <LogoTile className="size-9 rounded-[0.6875rem] md:size-12 md:rounded-control" />
              <LogoName className="h-6 md:h-8" />
              <span className="sr-only">{t.siteName}</span>
            </p>
            <p className="max-w-80 text-sm text-muted">{t.footer.note}</p>
            <LanguageSwitch className="link -my-1 inline-flex min-h-11 items-center gap-2 justify-self-start text-sm" />
          </div>
          <nav aria-label={t.footer.label} className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 md:gap-y-8">
            {groups.map((group) => (
              <div key={group.title} className="last:col-span-2 sm:last:col-span-1">
                <h2 className="mb-0.5 text-sm md:mb-1.5">{group.title}</h2>
                <ul>
                  {group.links.map(([path, label]) => (
                    <li key={path}>
                      <Link
                        href={localePath(locale, path)}
                        className="inline-flex min-h-11 items-center text-sm text-muted transition-colors hover:text-green"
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
      </div>
    </footer>
  );
}
