// Runs the golden tests in the Playwright image, so that every computer draws the same pixels.
//   npm run test:golden                          compares with the stored screenshots
//   npm run test:golden -- --update-snapshots    stores new ones
// SITE is the folder with the built site, relative to the repository.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("../..", import.meta.url));
const { version } = JSON.parse(readFileSync(new URL("../../node_modules/@playwright/test/package.json", import.meta.url), "utf8"));

const { status, error } = spawnSync("docker", [
  "run", "--rm", "--init", "--ipc=host",
  // on Linux the screenshots would otherwise belong to root
  ...(process.getuid ? ["--user", `${process.getuid()}:${process.getgid()}`, "--env", "HOME=/tmp"] : []),
  "--volume", `${repository}:/work`, "--workdir", "/work",
  "--env", `SITE=${process.env.SITE ?? "public"}`, "--env", `CI=${process.env.CI ?? ""}`,
  `mcr.microsoft.com/playwright:v${version}-noble`,
  "node", "node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2),
], { stdio: "inherit" });

if (error) {
  console.error(`Docker could not be started: ${error.message}`);
}
process.exit(status ?? 1);
