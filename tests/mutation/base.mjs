// Stryker changes the code in small ways and expects a test to fail each time. There are two runs, because it repeats the
// tests for every change: the logic is checked by the unit tests only, which are fast, and the rest by the integration tests.
export function stryker(project, mutate) {
  // read by vitest.config.mts
  process.env.TEST_PROJECT = project;
  return {
    testRunner: "vitest",
    plugins: ["@stryker-mutator/vitest-runner", "./tests/mutation/ignore-styles.mjs"],
    ignorers: ["styles"],
    mutate,
    ignorePatterns: ["public", "reports", "coverage", "tests/golden"],
    coverageAnalysis: "perTest",
    reporters: ["clear-text", "progress-append-only", "html", "json"],
    clearTextReporter: { allowColor: false, logTests: false, reportTests: false, reportMutants: true },
    htmlReporter: { fileName: `reports/mutation/${project}.html` },
    jsonReporter: { fileName: `reports/mutation/${project}.json` },
    // used only with --incremental, which repeats what changed since the last run
    incrementalFile: `reports/mutation/${project}-incremental.json`,
    tempDirName: `.stryker-tmp/${project}`,
    thresholds: { high: 90, low: 80, break: 80 },
  };
}
