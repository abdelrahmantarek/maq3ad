import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { MotionRoot } from "@/components/motion/motion-root";
import { Footer } from "@/components/shell/footer";
import { BottomNav, Header } from "@/components/shell/header";
import { Toaster } from "@/components/ui/toast";
import { dirOf, getDictionary, isLocale, locales } from "@/i18n";
import { isMock } from "@/lib/api";
import { fontVariables } from "@/lib/fonts";
import { MessagesProvider } from "@/lib/messages";
import { SessionProvider } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import "@/styles/globals.css";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf5ec",
  colorScheme: "light",
};

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { common } = await getDictionary(locale);
  return {
    metadataBase: siteUrl,
    title: { default: common.siteName, template: `%s | ${common.siteName}` },
    description: common.description,
    applicationName: common.siteName,
    formatDetection: { telephone: false, date: false, address: false, email: false },
    robots: { index: false, follow: true },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { common } = await getDictionary(locale);
  return (
    <html lang={locale} dir={dirOf(locale)} className={fontVariables}>
      <body>
        {/* Who the visitor is: asked for with the page, not after its code (lib/session-store.ts). */}
        {isMock ? null : <link rel="preload" as="fetch" href="/api/app/v1/auth/session" crossOrigin="anonymous" />}
        <MessagesProvider locale={locale} messages={{ common }}>
          <SessionProvider>
            <a
              href="#main"
              className="fixed start-4 top-2 z-50 -translate-y-20 rounded-full bg-accent px-5 py-2.5 font-bold text-accent-ink focus:translate-y-0"
            >
              {common.skipToContent}
            </a>
            <Header locale={locale} t={common} />
            {children}
            <Footer locale={locale} t={common} />
            <BottomNav locale={locale} t={common} />
            <Toaster />
            <MotionRoot />
          </SessionProvider>
        </MessagesProvider>
      </body>
    </html>
  );
}
