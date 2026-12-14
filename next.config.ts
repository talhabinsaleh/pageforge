import type { NextConfig } from "next";

// Static export served by Cloudflare Pages; the API lives in /functions (Pages Functions + D1).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
