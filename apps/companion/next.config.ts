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
    }, {
      // Only public reader files live here. Keep a warm reader usable offline.
      source: "/ocr/:path*",
      headers: [
        { key: "Cache-Control", value: "public, max-age=86400" },
        { key: "Content-Security-Policy", value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    }];
  },
  // Use the repository's scoped CONTEXT.md, keep dev runs free of generated instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
