import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const isVercelProd = process.env.VERCEL_ENV === "production";
const allowVercelLive = process.env.VERCEL_ENV === "preview";

/**
 * Enforced baseline CSP (`default-src 'none'` with explicit least-privilege directives).
 * Compatible with Next.js 16 Cache Components (PPR). Paired with a strict per-request
 * nonce + `'strict-dynamic'` + `require-trusted-types-for 'script'` Report-Only CSP
 * in `src/proxy.ts` (zero `'unsafe-inline'` / `'unsafe-eval'`).
 */
const contentSecurityPolicy = [
  "default-src 'none'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}${allowVercelLive ? " https://vercel.live" : ""}`,
  `style-src 'self' 'unsafe-inline'${allowVercelLive ? " https://vercel.live" : ""}`,
  `img-src 'self' data: blob:${allowVercelLive ? " https://vercel.live https://vercel.com" : ""}`,
  `font-src 'self' data:${allowVercelLive ? " https://vercel.live https://assets.vercel.com" : ""}`,
  `connect-src 'self'${allowVercelLive ? " https://vercel.live wss://ws-us3.pusher.com" : ""}`,
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  `frame-src 'self'${allowVercelLive ? " https://vercel.live" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isVercelProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

/**
 * All 12 HTTP Security Response Headers (HSTS is emitted dynamically in `src/proxy.ts`
 * strictly for non-localhost production HTTPS; COEP is intentionally omitted because
 * cross-origin isolation / SharedArrayBuffer is not used).
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "geolocation=(), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-site" },
  { key: "X-XSS-Protection", value: "0" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "motion", "radix-ui", "@number-flow/react"],
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const target = process.env.VERCEL_TARGET_ENV || process.env.VERCEL_ENV;
    const noIndex =
      target === "preview" || target === "staging" || process.env.VERCEL_ENV === "preview";
    return [
      {
        source: "/(.*)",
        headers: noIndex
          ? [...securityHeaders, { key: "X-Robots-Tag", value: "noindex, nofollow" }]
          : securityHeaders,
      },
      {
        source: "/.well-known/assetlinks.json",
        headers: [
          { key: "Content-Type", value: "application/json; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=3600" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
        ],
      },
      {
        source: "/opengraph-image",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, private" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/api/auth/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/invite/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/sign-in",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/sign-up",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
