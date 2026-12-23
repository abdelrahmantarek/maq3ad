import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthLayout } from "@/features/auth/components/AuthLayout";
import { ForgotForm, ForgotLead } from "@/features/auth/components/ForgotForm";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/forgot-password">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { auth } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/forgot-password", ...auth.meta.forgot });
}

export default async function ForgotPasswordPage({ params }: PageProps<"/[locale]/forgot-password">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { auth } = await getDictionary(locale);
  return (
    <AuthLayout locale={locale} auth={auth} title={auth.forgot.title} lead={<ForgotLead />}>
      <ForgotForm />
    </AuthLayout>
  );
}
