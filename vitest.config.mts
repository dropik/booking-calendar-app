import { defineConfig } from "vitest/config";

// the calendar works with local dates, and the hotel is in Italy
process.env.TZ = "Europe/Rome";

export default defineConfig({
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost:3000/" } },
    env: { API_URL: "http://localhost:3000/api/v1", VERSION: "0.0.0-test", DEBUG_PRINT_LIMIT: "0" },
    // written for bundlers: its imports have no file extensions
    server: { deps: { inline: [/@material\/material-color-utilities/] } },
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      reporter: ["text-summary", "html", "lcov"],
    },
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"] } },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.{ts,tsx}"],
          setupFiles: ["tests/integration/setup.ts"],
          testTimeout: 20000,
        },
      },
    ].filter(({ test }) => !process.env.TEST_PROJECT || test.name === process.env.TEST_PROJECT),
  },
});
