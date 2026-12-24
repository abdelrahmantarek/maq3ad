import AccountMenu from "@/features/auth/components/AccountMenu";
import PendingBar from "@/features/schedule/components/PendingBar";
import type { Dictionary, Locale } from "@/i18n";
import { languageScript } from "@/lib/language-script";
import { localePath } from "@/lib/routes";
import { BookingsIcon, CalendarIcon, HomeIcon, PitchIcon, SeatIcon } from "@/components/ui/icons";
import { Brand } from "./brand";
import { DemoBadge } from "./demo-strip";
import { LanguageSwitch } from "./language-switch";
import { NavLinks, type NavItem } from "./nav-links";
import { OfflineBar } from "./offline-bar";

function items(locale: Locale, t: Dictionary["common"]["nav"]): Record<"home" | "matches" | "pitches" | "bookings" | "calendar", NavItem> {
  return {
    home: { href: localePath(locale), label: t.home, icon: <HomeIcon /> },
    matches: { href: localePath(locale, "/matches"), label: t.matches, icon: <SeatIcon /> },
    pitches: { href: localePath(locale, "/pitches"), label: t.pitches, icon: <PitchIcon /> },
    bookings: { href: localePath(locale, "/bookings"), label: t.bookings, icon: <BookingsIcon /> },
    calendar: { href: localePath(locale, "/calendar"), label: t.calendar, icon: <CalendarIcon /> },
  };
}

/** Brand, sections (tablets up), language and account; under it the "finish your booking" slot. */
export function Header({ locale, t }: { locale: Locale; t: Dictionary["common"] }) {
  const { matches, pitches, bookings, calendar } = items(locale, t.nav);
  return (
    <header
      data-shell="header"
      className="sticky top-0 z-30 border-b border-line bg-bg short:static"
    >
      <OfflineBar />
      <script>{languageScript}</script>
      {/* Measures its own room, not the screen's: larger text needs the compact form sooner. */}
      <div className="shell @container">
        <div className="flex h-(--mq-header-row) items-center gap-1.5 @min-[22rem]:gap-2 @min-[44rem]:gap-3 @min-[58rem]:gap-4">
          <Brand locale={locale} name={t.siteName} />
          <DemoBadge />
          <nav aria-label={t.nav.main} className="hidden md:block @min-[58rem]:ms-4">
            <NavLinks look="header" items={[matches, pitches, bookings, calendar]} />
          </nav>
          <div className="ms-auto flex items-center @min-[22rem]:gap-1 @min-[44rem]:gap-2">
            <LanguageSwitch />
            <AccountMenu locale={locale} />
          </div>
        </div>
      </div>
      {/* Hangs from the header; the bar itself moves the page down by its height. */}
      <div data-shell="pending" className="absolute inset-x-0 top-full">
        <PendingBar locale={locale} />
      </div>
    </header>
  );
}

/** The phone's main navigation, within reach of the thumb: a capsule that floats over the page. */
export function BottomNav({ locale, t }: { locale: Locale; t: Dictionary["common"] }) {
  const { home, matches, pitches, bookings, calendar } = items(locale, t.nav);
  return (
    <nav
      data-shell="bottom-nav"
      aria-label={t.nav.main}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2 pb-[calc(var(--mq-nav-gap)+env(safe-area-inset-bottom))] md:hidden"
    >
      <div className="pointer-events-auto mx-auto h-(--mq-nav-bar) max-w-112 rounded-full border border-line bg-bg-raised px-2 shadow-raised">
        <NavLinks look="bottom" items={[home, matches, pitches, bookings, calendar]} />
      </div>
    </nav>
  );
}
