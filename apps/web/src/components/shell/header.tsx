import { Suspense } from "react";
import AccountMenu from "@/features/auth/components/AccountMenu";
import PendingBar from "@/features/schedule/components/PendingBar";
import type { Dictionary, Locale } from "@/i18n";
import { loadCities } from "@/lib/cities";
import { languageScript } from "@/lib/language-script";
import { localePath } from "@/lib/routes";
import { BallIcon, BookingsIcon, CalendarIcon, HomeIcon, PitchIcon } from "@/components/ui/icons";
import { Brand } from "./brand";
import { CityPicker } from "./city-picker";
import { LanguageSwitch } from "./language-switch";
import { NavLinks, type NavItem } from "./nav-links";
import { OfflineBar } from "./offline-bar";
import { PageBar } from "./page-bar";

function items(locale: Locale, t: Dictionary["common"]["nav"]): Record<"home" | "matches" | "pitches" | "bookings" | "calendar", NavItem> {
  return {
    home: { href: localePath(locale), label: t.home, icon: <HomeIcon /> },
    matches: { href: localePath(locale, "/matches"), label: t.matches, icon: <BallIcon /> },
    pitches: { href: localePath(locale, "/pitches"), label: t.pitches, icon: <PitchIcon /> },
    bookings: { href: localePath(locale, "/bookings"), label: t.bookings, icon: <BookingsIcon /> },
    calendar: { href: localePath(locale, "/calendar"), label: t.calendar, icon: <CalendarIcon /> },
  };
}

/**
 * Brand, sections (tablets up), the city, language (tablets up; a phone has it in the account menu
 * and in the footer) and account; under it the "finish your booking" slot. Below the main sections
 * a phone shows the way back and the page's title instead of brand and city.
 */
export async function Header({ locale, t }: { locale: Locale; t: Dictionary["common"] }) {
  const { matches, pitches, bookings, calendar } = items(locale, t.nav);
  const cities = await loadCities();
  return (
    <header data-shell="header" className="sticky top-0 z-30 short:relative">
      <OfflineBar />
      <script>{languageScript}</script>
      {/* Measures its own room, not the screen's: larger text needs the compact form sooner. */}
      <div className="shell @container">
        <div className="flex h-(--mq-header-row) items-center gap-2 @min-[44rem]:gap-3">
          {/* On a phone's inner page it takes the place of the logo and the city. */}
          <Suspense>
            <PageBar />
          </Suspense>
          <Brand locale={locale} name={t.siteName} line={t.brandLine} />
          <nav aria-label={t.nav.main} className="hidden md:block @min-[58rem]:ms-4">
            <NavLinks look="header" items={[matches, pitches, bookings, calendar]} />
          </nav>
          <div className="ms-auto flex min-w-0 items-center gap-1.5 md:gap-2">
            <CityPicker cities={cities} />
            <LanguageSwitch
              className={
                "hidden min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-2.5 text-sm font-bold text-green press " +
                "hover:bg-accent-soft md:inline-flex @max-[62rem]:[&>span:not(.sr-only)]:sr-only"
              }
            />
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

/** The phone's main navigation, within reach of the thumb, at the edge of the screen. */
export function BottomNav({ locale, t }: { locale: Locale; t: Dictionary["common"] }) {
  const { home, matches, pitches, bookings, calendar } = items(locale, t.nav);
  return (
    <nav
      data-shell="bottom-nav"
      aria-label={t.nav.main}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg-raised/95 pb-[env(safe-area-inset-bottom)] shadow-nav backdrop-blur-md md:hidden"
    >
      <div className="mx-auto h-(--mq-nav-h) max-w-160 px-1.5 py-1">
        <NavLinks look="bottom" items={[home, matches, pitches, bookings, calendar]} />
      </div>
    </nav>
  );
}
