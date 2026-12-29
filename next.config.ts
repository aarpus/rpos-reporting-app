import type { NextConfig } from "next";
import path from "node:path";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.151"],
  turbopack: {
    rules: {
      "*.sql": {
        loaders: [path.join(process.cwd(), "scripts", "sql-text-loader.cjs")],
        as: "*.js",
      },
    },
  },
  typescript: {
    tsconfigPath:
      process.env.NODE_ENV === "production"
        ? "tsconfig.build.json"
        : "tsconfig.json",
  },
  // OpenNext must copy the full package so its `workerd` export is available.
  serverExternalPackages: ["pg-cloudflare"],
  outputFileTracingIncludes: {
    "/api/admin/stores": ["./database/reporting/**/*.sql"],
  },
  async redirects() {
    return [
      {
        source: "/apidoc",
        destination: "/apidoc/index.html",
        permanent: false,
      },
      {
        source: "/apidoc/",
        destination: "/apidoc/index.html",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

if (
  process.env.DATABASE_URL &&
  !process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE
) {
  process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE =
    process.env.DATABASE_URL;
}

initOpenNextCloudflareForDev();
