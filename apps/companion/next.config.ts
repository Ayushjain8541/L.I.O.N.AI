import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // Use the repository's scoped CONTEXT.md, keep dev runs free of generated instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
