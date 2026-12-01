import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 3,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /haunt\.spec\.ts/ },
    // The 3D walk is drawn in software in a headless browser. Three of those at once starve the CPU, so the haunt
    // spec runs on its own, after everything else, one test at a time, with one retry for a slow software frame.
    { name: "entrance-3d", use: { ...devices["Desktop Chrome"] }, testMatch: /haunt\.spec\.ts/, dependencies: ["chromium"], fullyParallel: false, retries: 1 },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_APP_MODE: "judge",
      E2E_MOCK_AI: "1",
      NEXT_NO_DEV_FS_CACHE: "1",
      NEXT_DIST_DIR: ".next-e2e",
    },
  },
});
