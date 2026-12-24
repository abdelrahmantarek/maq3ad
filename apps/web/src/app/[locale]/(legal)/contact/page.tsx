import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/legal-page";
import { EmailLink, operatorFacts } from "@/components/legal/values";
import { buttonClass } from "@/components/ui/button";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { title, description } = (await getDictionary(locale)).legal.contact;
  return pageMetadata({ locale, path: "/contact", title, description, index: true });
}

export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = await getDictionary(locale);
  const t = dict.legal;
  const { operator, email, country } = operatorFacts(locale, t.unset);
  const facts = [
    [t.operator, operator],
    [t.email, <EmailLink key="email" email={email} unset={t.unset} />],
    [t.hosting, country],
  ] as const;
  return (
    <LegalPage locale={locale} dict={dict} doc={t.contact}>
      <div className="mb-7 grid gap-4 rounded-card border border-line bg-surface p-3.5 md:mb-12 md:gap-6 md:bg-card md:p-7">
        <dl className="grid gap-2.5 md:gap-4">
          {facts.map(([name, value]) => (
            <div key={name} className="grid gap-x-6 sm:grid-cols-[9rem_1fr]">
              <dt className="text-sm text-muted md:leading-7">{name}</dt>
              <dd className="font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        {email ? (
          <a href={`mailto:${email}`} className={buttonClass("primary", "md", "sm:justify-self-start")}>
            {t.writeUs}
          </a>
        ) : null}
      </div>
    </LegalPage>
  );
}
