import { defineConfig } from "@playwright/test";

const port = Number(process.env.COMPANION_TEST_PORT ?? 43103);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "tests",
  use: {
    baseURL,
    channel: "chromium",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  },
  webServer: {
    command: `pnpm build && pnpm start --hostname 127.0.0.1 --port ${port}`,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
    port,
    timeout: 120_000,
    reuseExistingServer: process.env.COMPANION_REUSE_SERVER === "1",
  },
});
