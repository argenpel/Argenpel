import type { NextConfig } from "next";

import { categories } from "./src/data/categories";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const portfolioPages = [
  "/",
  "/empresa",
  "/contacto",
  ...categories.map(({ slug }) => `/productos/${slug}`),
];
// Match complete documents so APIs and nested routes keep their frame protection.
const portfolioPathPattern = portfolioPages
  .map((path) => (path === "/" ? "$" : `${path.slice(1)}/?$`))
  .join("|");

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: `/((?!${portfolioPathPattern}).*)`,
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      ...portfolioPages.map((source) => ({
        source,
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors https://valmagraphic.com https://vntagencia.com",
          },
        ],
      })),
    ];
  },
  // There is no products index; send it to the first category.
  async redirects() {
    return [
      {
        source: "/productos",
        destination: `/productos/${categories[0].slug}`,
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
