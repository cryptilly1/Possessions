import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // E2E runs build into their own folder so they never collide with a `next dev` you already have open.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // Test runs set this to keep disk use small. Everyday `npm run dev` keeps Turbopack's cache for fast restarts.
  ...(process.env.NEXT_NO_DEV_FS_CACHE === "1" ? { experimental: { turbopackFileSystemCacheForDev: false } } : {}),
  // Recalls were called curses; they are hexes now. Old links still land.
  async redirects() {
    return [{ source: "/curses", destination: "/hexes", permanent: true }];
  },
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
