import { IBM_Plex_Sans_Arabic } from "next/font/google";

/**
 * One family drawn for Arabic and Latin together, downloaded at build time and served from this
 * origin, in the two weights the site uses. Its figures all have one width, so a countdown or a
 * total does not move as it changes.
 */
export const plex = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  display: "swap",
  variable: "--font-plex",
  // The stand-ins are in styles/fallback-fonts.css: the one made here fits Latin letters only.
  adjustFontFallback: false,
});

/** For <html>: the family as a variable, which styles/tokens.css reads. */
export const fontVariables = plex.variable;
