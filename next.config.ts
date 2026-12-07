import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";
const localMobileUrl = process.env.CAPACITOR_LOCAL_SERVER_URL?.trim();
const localMobileHost = localMobileUrl
  ? new URL(localMobileUrl.includes("://") ? localMobileUrl : `http://${localMobileUrl}`).hostname
  : undefined;
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDevelopment ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // View Transitions are enabled via CSS ::view-transition-old/new in globals.css
  poweredByHeader: false,
  // Login and financial form arguments must not appear in local dev logs.
  logging: { serverFunctions: false },
  allowedDevOrigins: ["127.0.0.1", "10.0.2.2", ...(localMobileHost ? [localMobileHost] : [])],
  experimental: {
    proxyClientMaxBodySize: "128kb",
    serverActions: {
      bodySizeLimit: "128kb",
    },
  },
  async redirects() {
    return [{
      source: "/manifest.json",
      destination: "/manifest.webmanifest",
      permanent: true,
    }];
  },
  async headers() {
    const securityHeaders = [
      { key: "Content-Security-Policy", value: contentSecurityPolicy },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-XSS-Protection", value: "0" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
      },
    ];

    return [
      { source: "/:path*", headers: securityHeaders },
      ...(!isDevelopment ? [{
        source: "/:path*",
        // Production builds also serve HTTP loopback URLs through local tunnels.
        // Safari upgrades localhost requests when this directive is present.
        missing: [{
          type: "header" as const,
          key: "host",
          value: "(?:localhost|127\\.0\\.0\\.1|\\[::1\\])(?::\\d+)?",
        }],
        headers: [
          { key: "Content-Security-Policy", value: `${contentSecurityPolicy}; upgrade-insecure-requests` },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      }] : []),
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
