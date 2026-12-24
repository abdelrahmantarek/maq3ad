import type { MetadataRoute } from "next";
import { defaultLocale, dirOf, getDictionary } from "@/i18n";

/** Lets phones add the site to the home screen with its name, icon and colours. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { common } = await getDictionary(defaultLocale);
  return {
    name: `${common.siteName} (${common.demo.badge})`,
    short_name: common.siteName,
    description: common.demo.strip,
    lang: defaultLocale,
    dir: dirOf(defaultLocale),
    start_url: "/",
    display: "minimal-ui",
    background_color: "#f5f2eb",
    theme_color: "#f5f2eb",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
