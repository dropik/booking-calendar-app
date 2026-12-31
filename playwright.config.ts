import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/golden",
  testMatch: "*.test.ts",
  outputDir: "test-results",
  snapshotPathTemplate: "{testDir}/screenshots/{testFileName}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // a test that passes only at the second attempt hides a problem
  retries: 0,
  workers: process.env.CI ? 4 : 6,
  reporter: [["list"], ["html", { open: "never" }]],
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      // only differences that come from the processor are accepted: a slightly different shade, and a few pixels at the edge of
      // a curve. More would hide real changes, because the shades of a pressed button are close to each other.
      threshold: 0.01,
      maxDiffPixels: 20,
    },
  },
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1600, height: 900 },
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    colorScheme: "light",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `node tests/golden/server.mjs ${process.env.SITE ?? "public"} 4173`,
    url: "http://127.0.0.1:4173",
  },
});
