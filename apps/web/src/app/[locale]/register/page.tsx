import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthLayout } from "@/features/auth/components/AuthLayout";
import { RegisterForm } from "@/features/auth/components/RegisterForm";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/register">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { auth } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/register", ...auth.meta.register });
}

export default async function RegisterPage({ params }: PageProps<"/[locale]/register">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { auth } = await getDictionary(locale);
  return (
    <AuthLayout locale={locale} auth={auth} title={auth.register.title} lead={auth.register.lead}>
      <RegisterForm />
    </AuthLayout>
  );
}
