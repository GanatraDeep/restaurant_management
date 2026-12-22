import type { NextConfig } from "next";

// Browser only ever talks to ONE origin (this Next.js server) — API calls
// are proxied server-side to the backend. Same reasoning as nodedr-pos:
// this keeps the session cookie first-party, avoiding the cross-origin
// cookie fragility that broke that app's very first version. NOTE: Next
// bakes the rewrite destination at build time, so in Docker this must come
// from a build ARG, not a runtime env var (see nodedr-pos memory).
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4001";

// Rasoi OS: the kitchen SOPs plus the POS (billing, orders, tables, menu,
// kitchen display, delivery, customers, reports, stock). The back-office
// screens below are not part of it yet: their routes go to the kitchen (the
// code stays).
const POS_SCREENS = ["team", "accounting", "marketing", "operations", "attendance"];
const POS_SETTINGS: string[] = [];
const POS_PUBLIC = ["docs", "pricing"];

const nextConfig: NextConfig = {
  output: "standalone",
  async redirects() {
    return [
      ...POS_SCREENS.flatMap((s) => [
        { source: `/${s}`, destination: "/sop", permanent: false },
        { source: `/${s}/:path*`, destination: "/sop", permanent: false },
      ]),
      ...POS_SETTINGS.map((s) => ({ source: `/settings/${s}`, destination: "/settings", permanent: false })),
      ...POS_PUBLIC.flatMap((s) => [
        { source: `/${s}`, destination: "/", permanent: false },
        { source: `/${s}/:path*`, destination: "/", permanent: false },
      ]),
    ];
  },
  // socket.io's endpoint is literally "/socket.io/" — the backend 404s on the
  // slash-less form, so Next must not redirect it.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
      // Realtime push (socket.io) goes through the same origin too: in
      // production only this web server is reachable, never the backend's
      // own port. socket.io starts with long-polling, which proxies fine.
      // Literal first: an empty :path* would drop the trailing slash.
      { source: "/socket.io/", destination: `${BACKEND_URL}/socket.io/` },
      { source: "/socket.io/:path+", destination: `${BACKEND_URL}/socket.io/:path+` },
    ];
  },
};

export default nextConfig;
