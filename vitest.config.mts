import { defineConfig } from "vitest/config";

// the calendar works with local dates, and the hotel is in Italy
process.env.TZ = "Europe/Rome";

// chosen by the mutation tests (tests/mutation/run.mjs)
const testFiles = process.env.TEST_FILES?.split(/,(?![^{]*})/);

export default defineConfig({
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost:3000/" } },
    env: { API_URL: "http://localhost:3000/api/v1", VERSION: "0.0.0-test", DEBUG_PRINT_LIMIT: "0" },
    // written for bundlers: its imports have no file extensions
    // Redux Toolkit keeps listeners of the window in a variable: tests start the app from zero, and it has to do the same
    server: { deps: { inline: [/@material\/material-color-utilities/, /@reduxjs\/toolkit/] } },
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      reporter: ["text-summary", "html", "lcov"],
    },
    projects: [
      { extends: true, test: { name: "unit", include: testFiles ?? ["tests/unit/**/*.test.ts"] } },
      {
        extends: true,
        test: {
          name: "integration",
          include: testFiles ?? ["tests/integration/**/*.test.tsx"],
          setupFiles: ["tests/integration/setup.ts"],
          testTimeout: 20000,
        },
      },
    ].filter(({ test }) => !testFiles || testFiles.every(files => files.startsWith(`tests/${test.name}/`))),
  },
});
