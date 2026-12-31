import { parts } from "./parts.mjs";

// set by run.mjs
const part = process.env.MUTATION_PART;

export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner", "@stryker-mutator/typescript-checker", "./tests/mutation/ignore-styles.mjs"],
  ignorers: ["styles"],
  // what is drawn while a page loads is covered by the golden tests too
  mutate: [...parts[part].code, "!src/**/Skeleton.tsx"],
  // leaves out changes that TypeScript would refuse
  checkers: ["typescript"],
  tsconfigFile: "tsconfig.json",
  ignorePatterns: ["public", "reports", "coverage", "tests/golden"],
  coverageAnalysis: "perTest",
  reporters: ["clear-text", "progress-append-only", "html", "json"],
  clearTextReporter: { allowColor: false, logTests: false, reportTests: false },
  htmlReporter: { fileName: `reports/mutation/${part}.html` },
  jsonReporter: { fileName: `reports/mutation/${part}.json` },
  incrementalFile: `reports/mutation/${part}-incremental.json`,
  tempDirName: `.stryker-tmp/${part}`,
  // more than the longest wait of a test, so that a failing test is seen as such
  timeoutMS: 15000,
  warnings: { slow: false },
  thresholds: { high: 90, low: 80, break: 80 },
};
