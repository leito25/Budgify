import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const MINIMUM_NODE = 24;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, cwd = ".") {
  const result = spawnSync(command, { shell: true, stdio: "inherit", cwd });
  if (result.status !== 0) fail(`Failed: ${command}`);
}

if (Number(process.versions.node.split(".")[0]) < MINIMUM_NODE)
  fail(`The Android build needs Node ${MINIMUM_NODE} or newer.`);

// Imported after the version check: older Node cannot load TypeScript.
const { serviceAddress } = await import("../shared/native/service-url.ts");
try {
  serviceAddress(process.env.BUDGIFY_SERVICE_URL);
} catch (error) {
  fail(`BUDGIFY_SERVICE_URL: ${error.message}`);
}

run("npx tsc --noEmit");
run("npx vite build --mode android");
run("npx cap sync android");
const gradle = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
run(`${gradle} assembleDebug`, resolve("android"));
console.log("APK: android/app/build/outputs/apk/debug/app-debug.apk");
