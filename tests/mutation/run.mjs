// Stryker changes the code in small ways and expects a test to fail each time. It repeats the tests for every change,
// so every part of the code is checked only with the tests that are about it.
//   npm run test:mutation -- settings
//   npm run test:mutation -- settings --incremental    repeats what changed since the last run
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { parts } from "./parts.mjs";

const [part, ...options] = process.argv.slice(2);
if (!(part in parts)) {
  console.error(`Choose a part: ${Object.keys(parts).join(", ")}`);
  process.exit(1);
}

const stryker = fileURLToPath(new URL("../../node_modules/@stryker-mutator/core/bin/stryker.js", import.meta.url));
const { status } = spawnSync(process.execPath, [stryker, "run", "tests/mutation/stryker.config.mjs", ...options], {
  stdio: "inherit",
  env: { ...process.env, MUTATION_PART: part, TEST_FILES: parts[part].tests.join(",") },
});
process.exit(status ?? 1);
