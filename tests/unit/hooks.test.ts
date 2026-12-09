import { spawnSync } from "node:child_process";
import {
  chmodSync,
  linkSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

function runHook(script: string, input: object, env = process.env) {
  return spawnSync(process.execPath, [resolve(".github", "hooks", script)], {
    input: JSON.stringify(input),
    encoding: "utf8",
    env,
  });
}

describe("agent hooks", () => {
  it.each([
    {
      toolName: "apply_patch",
      toolArgs: "*** Begin Patch\n*** Update File: .env\n*** End Patch",
    },
    {
      toolName: "apply_patch",
      toolArgs: "*** Begin Patch\n*** Move to: folder/.env\n*** End Patch",
    },
    { toolName: "edit", toolArgs: { path: "C:\\project\\.env" } },
    {
      toolName: "powershell",
      toolArgs: { command: 'Set-Content -LiteralPath ".env" -Value "test"' },
    },
  ])("denies direct .env edits", (event) => {
    const result = runHook("protect-env.mjs", event);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).permissionDecision).toBe("deny");
  });

  it.each([
    {
      toolName: "apply_patch",
      toolArgs: "*** Begin Patch\n*** Update File: .env.example\n*** End Patch",
    },
    { toolName: "view", toolArgs: { path: ".env" } },
    {
      toolName: "powershell",
      toolArgs: { command: "node -p process.env.PATH" },
    },
  ])("allows unrelated tool calls", (event) => {
    const result = runHook("protect-env.mjs", event);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({});
  });

  it("fails closed on a malformed pre-tool event", () => {
    expect(runHook("protect-env.mjs", {}).status).not.toBe(0);
  });

  // One launch of the hook per test, so each stays under the time limit.
  function runStopHook(exitCode: "0" | "1", stopHookActive: boolean) {
    const directory = mkdtempSync(join(tmpdir(), "budgify-hook-"));
    try {
      const windows = process.platform === "win32";
      const npm = join(directory, windows ? "npm.cmd" : "npm");
      writeFileSync(
        npm,
        windows
          ? "@echo off\r\necho CHECK_SENTINEL\r\nexit /b %HOOK_TEST_EXIT%\r\n"
          : '#!/bin/sh\necho CHECK_SENTINEL\nexit "$HOOK_TEST_EXIT"\n',
      );
      if (!windows) chmodSync(npm, 0o755);
      return runHook(
        "check-stop.mjs",
        { cwd: process.cwd(), stop_hook_active: stopHookActive },
        {
          ...process.env,
          PATH: `${directory}${delimiter}${process.env.PATH}`,
          HOOK_TEST_EXIT: exitCode,
        },
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  it("blocks a failed quick check", () => {
    const failed = runStopHook("1", false);
    expect(failed.status).toBe(0);
    expect(JSON.parse(failed.stdout)).toMatchObject({
      decision: "block",
      reason: expect.stringContaining("CHECK_SENTINEL"),
    });
  });

  it("lets a continued turn stop, still reporting the failure", () => {
    const continued = runStopHook("1", true);
    expect(JSON.parse(continued.stdout)).toEqual({});
    expect(continued.stderr).toContain("CHECK_SENTINEL");
  });

  it("allows a passing quick check", () => {
    expect(JSON.parse(runStopHook("0", false).stdout)).toEqual({});
  });

  it("runs the check from the canonical working directory", () => {
    const directory = mkdtempSync(join(tmpdir(), "budgify-hook-cwd-"));
    try {
      const windows = process.platform === "win32";
      const npm = join(directory, windows ? "npm.cmd" : "npm");
      writeFileSync(
        npm,
        windows
          ? "@echo off\r\ncd\r\nexit /b 1\r\n"
          : "#!/bin/sh\npwd -P\nexit 1\n",
      );
      if (!windows) chmodSync(npm, 0o755);
      const cwd = realpathSync.native(process.cwd());
      const eventCwd = windows
        ? cwd.replace(/^[A-Z]:/, (drive) => drive.toLowerCase())
        : cwd;
      const result = runHook(
        "check-stop.mjs",
        { cwd: eventCwd, stop_hook_active: false },
        { ...process.env, PATH: `${directory}${delimiter}${process.env.PATH}` },
      );
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toMatchObject({
        decision: "block",
        reason: expect.stringContaining(cwd),
      });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

// One script under five names: macOS spends time vetting every new executable.
function writeStubCommands(directory: string) {
  const windows = process.platform === "win32";
  const extension = windows ? ".cmd" : "";
  const stub = join(directory, `gitleaks${extension}`);
  writeFileSync(
    stub,
    windows
      ? '@echo off\r\nif not "%~n0"=="gitleaks" exit /b 0\r\n@echo %* | findstr /c:"--verbose" >nul\r\nif errorlevel 1 exit /b 2\r\n@echo %* | findstr /c:"--redact" >nul\r\nif errorlevel 1 exit /b 2\r\necho FINDING_DETAILS_REDACTED\r\nexit /b 1\r\n'
      : '#!/bin/sh\n[ "${0##*/}" = gitleaks ] || exit 0\ncase " $* " in *" --verbose "*) ;; *) exit 2;; esac\ncase " $* " in *" --redact "*) echo FINDING_DETAILS_REDACTED;; esac\nexit 1\n',
  );
  if (!windows) chmodSync(stub, 0o755);
  for (const command of ["npx", "npm", "ruff", "ty"])
    linkSync(stub, join(directory, `${command}${extension}`));
}

describe("pre-commit hook", () => {
  it("reports redacted secret findings and skips tests", () => {
    const directory = mkdtempSync(join(tmpdir(), "budgify-check-"));
    try {
      writeStubCommands(directory);

      const result = spawnSync(
        process.execPath,
        [resolve("scripts", "check.mjs"), "--precommit"],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: `${directory}${delimiter}${process.env.PATH}`,
          },
        },
      );
      expect(result.status).toBe(1);
      expect(result.stdout).toContain("FINDING_DETAILS_REDACTED");
      expect(result.stdout).not.toContain("--- Tests ---");
      expect(result.stderr).toContain("Gitleaks failed");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
