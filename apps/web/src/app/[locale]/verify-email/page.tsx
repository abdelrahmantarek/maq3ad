import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthLayout } from "@/features/auth/components/AuthLayout";
import { VerifyEmail } from "@/features/auth/components/VerifyEmail";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/verify-email">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { auth } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/verify-email", ...auth.meta.verify });
}

export default async function VerifyEmailPage({ params }: PageProps<"/[locale]/verify-email">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { auth } = await getDictionary(locale);
  return (
    <AuthLayout locale={locale} auth={auth} title={auth.verify.title} lead={auth.verify.lead}>
      <VerifyEmail />
    </AuthLayout>
  );
}
