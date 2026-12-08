import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    TURSO_DATABASE_URL:
      process.env.TURSO_DATABASE_URL ||
      "libsql://elingno-gmnxstudio.aws-ap-southeast-1.turso.io",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY:
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      "BAzyH4p1wFbW-saQ-Kgx7dHZcdkDQN3mA5PM7am7T0qo1UB_TtCpBvuues291fyJwhc_xAb8eXDxnaujUw-ReAM",
    VAPID_SUBJECT:
      process.env.VAPID_SUBJECT || "mailto:gmnx.studio@gmail.com",
  },
  // Ensure server components and edge runtime run cleanly
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Permissions-Policy",
            value: "microphone=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
