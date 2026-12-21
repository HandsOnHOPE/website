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
  // Match the live host's apex-to-www direction, including during rollback.
  // Only the exact apex redirects; the health check and preview hosts do not.
  async redirects() {
    return [
      {
        source: "/:path((?!api/healthz$).*)",
        has: [{ type: "host", value: "handsonhope\\.ngo" }],
        destination: "https://www.handsonhope.ngo/:path",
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
