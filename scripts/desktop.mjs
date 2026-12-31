// Runs or packages the Windows app against the service in BUDGIFY_SERVICE_URL.
//
//   node scripts/desktop.mjs <start|package>
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const COMMANDS = {
  start: "npx electron .",
  package:
    "npx electron-builder --config desktop/electron-builder.yml --win --x64 --publish never",
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command) {
  const result = spawnSync(command, { shell: true, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const command = COMMANDS[process.argv[2]];
if (!command) fail("Use: node scripts/desktop.mjs <start|package>");
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

rmSync("dist-desktop", { recursive: true, force: true });
run("npx tsc -p desktop/tsconfig.json");

const { parseServiceAddress } =
  await import("../dist-desktop/service-address.js");
let serviceUrl;
try {
  serviceUrl = parseServiceAddress(process.env.BUDGIFY_SERVICE_URL);
} catch (error) {
  fail(`BUDGIFY_SERVICE_URL: ${error.message}`);
}

run("npm run build");
writeFileSync("dist-desktop/service.json", JSON.stringify({ serviceUrl }));
run(command);
