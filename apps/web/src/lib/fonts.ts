import { Alexandria, Barlow_Condensed } from "next/font/google";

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

/**
 * The scoreboard: condensed, heavy figures of one width, for a countdown, a large price and the
 * day on a date (`font-score`). Not preloaded, so it never competes with the page's first
 * picture; its stand-in in styles/fallback-fonts.css has the same width.
 */
export const score = Barlow_Condensed({
  subsets: ["latin"],
  weight: "700",
  display: "swap",
  variable: "--font-barlow",
  preload: false,
  adjustFontFallback: false,
});

/** For <html>: both families as variables, which styles/tokens.css reads. */
export const fontVariables = `${alexandria.variable} ${score.variable}`;
