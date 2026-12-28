import type { NextConfig } from "next";

const config: NextConfig = {
  // Baked in at build time so /api/health can say which commit is live.
  env: { APP_VERSION: process.env.APP_VERSION ?? "dev" },
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  // The embedded database is only for local use.
  outputFileTracingExcludes: { "/*": ["node_modules/@electric-sql/**"] },
  poweredByHeader: false,
  // Links from before there were schools.
  async redirects() {
    return ["student", "teacher", "principal"].map((who) => ({ source: `/${who}/:rest*`, destination: "/", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default config;
