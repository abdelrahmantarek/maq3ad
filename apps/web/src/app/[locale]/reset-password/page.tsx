import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthLayout } from "@/features/auth/components/AuthLayout";
import { ResetForm } from "@/features/auth/components/ResetForm";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/reset-password">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { auth } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/reset-password", ...auth.meta.reset });
}

export default async function ResetPasswordPage({ params }: PageProps<"/[locale]/reset-password">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { auth } = await getDictionary(locale);
  return (
    <AuthLayout locale={locale} auth={auth} title={auth.reset.title} lead={auth.reset.lead}>
      <ResetForm />
    </AuthLayout>
  );
}
