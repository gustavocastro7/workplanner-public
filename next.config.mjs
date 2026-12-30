import { readFileSync } from "node:fs"

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"))

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  turbopack: {},
  env: {
    APP_VERSION: pkg.version,
  },
  allowedDevOrigins: ['localhost', '127.0.0.1'],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  webpack: (config, { isServer, nextRuntime }) => {
    if (isServer) {
      // Remove the auto-generated _global-error page from the build
      const originalEntry = config.entry;
      config.entry = async () => {
        const entries = await originalEntry();
        // Filter out _global-error page
        const filtered = {};
        for (const [key, value] of Object.entries(entries)) {
          if (!key.includes('_global-error')) {
            filtered[key] = value;
          }
        }
        return filtered;
      };
    }
    return config;
  },
};

export default nextConfig;