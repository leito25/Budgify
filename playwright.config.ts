import { defineConfig, devices } from "@playwright/test";
import { findFreePorts } from "./tests/e2e/free-ports";

const chrome = process.env.PLAYWRIGHT_USE_CHROME ? "chrome" : undefined;

// Each project gets its own test server with its own in-memory database,
// so browsers running in parallel never share data. The ports are chosen once
// per run and handed to the workers, which load this file again, through the
// environment, so runs in other worktrees never share a port.
const PORTS_VARIABLE = "BUDGIFY_E2E_PORTS";
const PROJECT_COUNT = 4;
const ports = process.env[PORTS_VARIABLE]
  ? process.env[PORTS_VARIABLE].split(",").map(Number)
  : await findFreePorts(PROJECT_COUNT);
process.env[PORTS_VARIABLE] = ports.join(",");

const projects = [
  {
    name: "chromium",
    port: ports[0],
    use: { ...devices["Desktop Chrome"], channel: chrome },
  },
  { name: "firefox", port: ports[1], use: { ...devices["Desktop Firefox"] } },
  { name: "webkit", port: ports[2], use: { ...devices["Desktop Safari"] } },
  {
    name: "mobile-chromium",
    port: ports[3],
    use: {
      ...devices["Desktop Chrome"],
      channel: chrome,
      viewport: { width: 375, height: 667 },
    },
  },
];

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // Firefox crashes in the accessibility checks with more than two workers.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  // Firefox sometimes crashes the page inside axe; one retry absorbs that locally.
  retries: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure" },
  projects: projects.map(({ name, port, use }) => ({
    name,
    use: { ...use, baseURL: `http://127.0.0.1:${port}` },
  })),
  webServer: projects.map(({ port }) => ({
    command: `uv run python tests/e2e/server.py --port ${port}`,
    url: `http://127.0.0.1:${port}/health`,
    // Never adopt a server that is already running: it may be another worktree's.
    reuseExistingServer: false,
    timeout: 30_000,
  })),
});
