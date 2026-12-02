// Runs a command while holding a lock shared by every worktree on this
// computer, so the heavy test suites take turns instead of fighting over cores
// and memory. The timing-sensitive tests and the browsers fail when starved.
//
//   node scripts/exclusive.mjs <command...>
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LOCK_DIRECTORY = join(tmpdir(), "budgify-test-lock");
const OWNER_FILE = join(LOCK_DIRECTORY, "owner");
const POLL_MS = 250;

function processIsRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function ownerIsGone() {
  try {
    return !processIsRunning(Number(readFileSync(OWNER_FILE, "utf8")));
  } catch {
    return false; // The owner is still naming itself, or has just left.
  }
}

function tryAcquire() {
  try {
    mkdirSync(LOCK_DIRECTORY);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (ownerIsGone()) rmSync(LOCK_DIRECTORY, { recursive: true, force: true });
    return false;
  }
  writeFileSync(OWNER_FILE, String(process.pid));
  return true;
}

while (!tryAcquire())
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));

const child = spawn(process.argv.slice(2).join(" "), {
  shell: true,
  stdio: "inherit",
});
child.on("exit", (code) => {
  rmSync(LOCK_DIRECTORY, { recursive: true, force: true });
  process.exit(code ?? 1);
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
