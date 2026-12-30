import { parts } from "./parts.mjs";

// set by run.mjs
const part = process.env.MUTATION_PART;

export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner", "./tests/mutation/ignore-styles.mjs"],
  ignorers: ["styles"],
  mutate: parts[part].code,
  ignorePatterns: ["public", "reports", "coverage", "tests/golden"],
  coverageAnalysis: "perTest",
  reporters: ["clear-text", "progress-append-only", "html", "json"],
  clearTextReporter: { allowColor: false, logTests: false, reportTests: false, reportMutants: false },
  htmlReporter: { fileName: `reports/mutation/${part}.html` },
  jsonReporter: { fileName: `reports/mutation/${part}.json` },
  incrementalFile: `reports/mutation/${part}-incremental.json`,
  tempDirName: `.stryker-tmp/${part}`,
  // more than the longest wait of a test, so that a failing test is seen as such
  timeoutMS: 15000,
  warnings: { slow: false },
  thresholds: { high: 90, low: 80, break: 80 },
};
