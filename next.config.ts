import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Test runs set this to keep disk use small. Everyday `npm run dev` keeps Turbopack's cache for fast restarts.
  ...(process.env.NEXT_NO_DEV_FS_CACHE === "1" ? { experimental: { turbopackFileSystemCacheForDev: false } } : {}),
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
