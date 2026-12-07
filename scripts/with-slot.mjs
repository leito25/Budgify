// Runs a command inside a semaphore that allows at most MAX_SLOTS concurrent
// runs across all worktrees on this machine. When all slots are taken the
// process announces it is waiting and polls until one is free.
//
//   node scripts/with-slot.mjs <command...>
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_SLOTS = 2;
const BASE = join(tmpdir(), "budgify-check-slots");
const POLL_MS = 500;

function processIsRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function slotOwnerIsGone(slotDir) {
  try {
    const pid = Number(readFileSync(join(slotDir, "owner"), "utf8"));
    return !processIsRunning(pid);
  } catch {
    return false; // Owner is still naming itself, or just left.
  }
}

function tryClaimSlot() {
  mkdirSync(BASE, { recursive: true });
  for (let i = 0; i < MAX_SLOTS; i++) {
    const dir = join(BASE, `slot-${i}`);
    try {
      mkdirSync(dir);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (slotOwnerIsGone(dir)) rmSync(dir, { recursive: true, force: true });
      continue;
    }
    writeFileSync(join(dir, "owner"), String(process.pid));
    return dir;
  }
  return null;
}

let slotDir = null;
let announced = false;
while ((slotDir = tryClaimSlot()) === null) {
  if (!announced) {
    console.log(
      `Waiting for a free test slot (${MAX_SLOTS} allowed at once)…`,
    );
    announced = true;
  }
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}

if (announced) console.log("Got a slot. Starting.");

function release() {
  if (slotDir) {
    rmSync(slotDir, { recursive: true, force: true });
    slotDir = null;
  }
}

const child = spawn(process.argv.slice(2).join(" "), {
  shell: true,
  stdio: "inherit",
});
child.on("exit", (code) => {
  release();
  process.exit(code ?? 1);
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    release();
    child.kill(signal);
  });
