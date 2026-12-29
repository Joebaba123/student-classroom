import type { NextConfig } from "next";

const config: NextConfig = {
  // Baked in at build time so /api/health can say which commit is live.
  env: { APP_VERSION: process.env.APP_VERSION ?? "dev" },
  serverExternalPackages: ["pg", "@electric-sql/pglite", "nodemailer"],
  // The embedded database is only for local use.
  outputFileTracingExcludes: { "/*": ["node_modules/@electric-sql/**"] },
  poweredByHeader: false,
  // Links from before there were schools, and from before each side had its own addresses.
  async redirects() {
    const entrances = ["student", "teacher", "principal"].flatMap((who) => [`/${who}`, `/${who}/signin`, `/${who}/signup`]);
    return [
      ...entrances.map((source) => ({ source, destination: "/", permanent: false })),
      ...["/classes/:rest*", "/messages/:rest*"].map((source) => ({ source, destination: "/dashboard", permanent: false })),
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default config;
