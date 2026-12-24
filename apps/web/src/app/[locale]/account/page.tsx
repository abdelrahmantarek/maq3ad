import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page, PageHeader } from "@/components/ui/page";
import { AccountView } from "@/features/account/components/AccountView";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/account">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { account } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/account", ...account.meta });
}

export default async function AccountPage({ params }: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { account, auth, schedule } = await getDictionary(locale);
  return (
    <Page>
      <PageHeader title={account.title} inBar intro={<span className="max-md:hidden">{account.meta.description}</span>} />
      <MessagesProvider locale={locale} messages={{ account, auth, schedule }}>
        <AccountView />
      </MessagesProvider>
    </Page>
  );
}
