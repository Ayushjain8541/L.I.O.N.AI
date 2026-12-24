import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  async headers() {
    return [{
      source: "/circle",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; form-action 'none'" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    }];
  },
  // Use the repository's scoped CONTEXT.md, keep dev runs free of generated instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
