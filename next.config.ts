import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Old addresses keep working: they send people to the page that replaced them.
  async redirects() {
    return [
      { source: "/audit", destination: "/security", permanent: false },
      { source: "/organization", has: [{ type: "query", key: "tab", value: "(roles|permissions)" }], destination: "/roles", permanent: false },
      { source: "/invites", destination: "/staff/invitations", permanent: false },
      { source: "/terminals", destination: "/devices", permanent: false },
      { source: "/account", destination: "/profile", permanent: false },
      { source: "/account/change-password", destination: "/profile?tab=signin", permanent: false },
      { source: "/account/two-step-setup", destination: "/profile?tab=two-step", permanent: false },
      { source: "/security/rules", destination: "/security?tab=policies", permanent: false },
      { source: "/security/sessions", destination: "/security?tab=sessions", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
