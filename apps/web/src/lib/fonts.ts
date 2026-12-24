import { Alexandria } from "next/font/google";

/**
 * One family drawn for Arabic and Latin together, downloaded at build time and served from
 * this origin. The site uses two weights of its variable file: 400 and 700.
 */
export const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-alexandria",
  // The stand-ins are in styles/fallback-fonts.css: the one made here fits Latin letters only.
  adjustFontFallback: false,
});
