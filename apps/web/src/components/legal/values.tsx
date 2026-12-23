import Link from "next/link";
import type { ReactNode } from "react";
import type { Dictionary, Locale } from "@/i18n";
import { countryName, formatNumber } from "@/lib/format";
import { statedRules } from "@/lib/legal";
import { localePath } from "@/lib/routes";
import { site } from "@/lib/site";

/** Who runs the site and from where, as the environment says; a stand-in on a local copy. */
export function operatorFacts(locale: Locale, unset: string) {
  return {
    operator: site.SITE_OPERATOR_NAME ?? unset,
    email: site.SITE_CONTACT_EMAIL,
    country: site.SITE_HOSTING_COUNTRY ? countryName(site.SITE_HOSTING_COUNTRY, locale) : unset,
  };
}

export function EmailLink({ email, unset }: { email: string | undefined; unset: string }) {
  if (!email) return unset;
  return (
    <a href={`mailto:${email}`} dir="ltr" className="link break-all">
      {email}
    </a>
  );
}

/** What stands in the {placeholders} of the legal texts: links, stated rules, operator. */
export function legalValues(locale: Locale, dict: Dictionary): Record<string, ReactNode> {
  const { common, legal } = dict;
  const links: Record<string, [string, string]> = {
    terms: ["/terms", common.footer.terms],
    privacy: ["/privacy", common.footer.privacy],
    cancellation: ["/cancellation", common.footer.cancellation],
    cookies: ["/cookies", common.footer.cookies],
    contact: ["/contact", common.footer.contact],
    bookings: ["/bookings", common.nav.bookings],
    account: ["/account", legal.accountLink],
  };
  const { operator, email, country } = operatorFacts(locale, legal.unset);
  return {
    ...Object.fromEntries(
      Object.entries(links).map(([key, [path, label]]) => [
        key,
        <Link key={key} href={localePath(locale, path)} className="link">
          {label}
        </Link>,
      ]),
    ),
    ...Object.fromEntries(Object.entries(statedRules).map(([key, n]) => [key, formatNumber(n, locale)])),
    operator,
    country,
    email: <EmailLink email={email} unset={legal.unset} />,
  };
}
