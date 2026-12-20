import type { NextConfig } from "next";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;

const nextConfig: NextConfig = {
  // Opt in for the portable Azure build. Keep the default hosting behavior unchanged.
  ...(process.env.HOPE_STANDALONE_BUILD === "true" ? { output: "standalone" as const } : {}),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
        port: "",
        pathname: projectId && dataset ? `/images/${projectId}/${dataset}/**` : "/**",
      },
    ],
  },
  // Only the exact public www alias redirects; the probe and preview hosts do not.
  async redirects() {
    return [
      {
        source: "/:path((?!api/healthz$).*)",
        has: [{ type: "host", value: "www\\.handsonhope\\.ngo" }],
        destination: "https://handsonhope.ngo/:path",
        permanent: true,
      },
    ];
  },
  /**
   * Rewrites /donate to /support so requests to /donate serve the support page
   * without creating an HTTP redirect loop with cached redirects.
   * Rewrites /partners to /partners-and-collaborations to support shorthand route.
   */
  async rewrites() {
    return [
      {
        source: "/donate",
        destination: "/support",
      },
      {
        source: "/partners",
        destination: "/partners-and-collaborations",
      },
    ];
  },
};

export default nextConfig;
