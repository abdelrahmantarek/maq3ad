import type { NextConfig } from "next";
import { parseEnv } from "./src/lib/env";
import { privatePaths, securityHeaders } from "./src/lib/security-headers";

// A wrong or missing value stops the build here instead of surfacing on the live site.
const env = parseEnv(process.env);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [70, 75],
    // Our own pictures only: nothing is fetched from another address.
    remotePatterns: [],
  },
  transpilePackages: ["@maq3ad/seatmap", "@maq3ad/controls"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser only talks to this origin. Only the customers' part of the API is forwarded: the
  // staff panel, the development tools and the health checks have no address on this site.
  async rewrites() {
    return [{ source: "/api/app/:path*", destination: `${env.API_INTERNAL_URL}/api/app/:path*` }];
  },
  async headers() {
    return [
      {
        // A browser may keep a page but asks before it shows it again. Next's own answer allows a
        // day without asking, which is meant for a cache in front of the site: in a browser, pages
        // of an old release would then meet the code of a new one.
        source: "/((?!api/|_next/|internal/).*)",
        headers: [{ key: "Cache-Control", value: "private, no-cache" }],
      },
      {
        // The API answers with its own headers.
        source: "/((?!api/app/).*)",
        headers: securityHeaders({
          https: env.NEXT_PUBLIC_SITE_URL.startsWith("https:"),
          development: process.env.NODE_ENV === "development",
        }),
      },
      {
        source: "/internal/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        // Made-up matches and personal pages stay out of search engines, whatever the page says.
        source: `/:locale(ar|en)/:section(${privatePaths.join("|")})/:rest*`,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
};

export default nextConfig;
