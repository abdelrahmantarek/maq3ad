import type { NextConfig } from "next";

// The browser only talks to this origin; /api is forwarded to the API server.
const apiOrigin = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:5320";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  transpilePackages: ["@maq3ad/seatmap"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
