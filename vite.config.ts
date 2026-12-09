import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8765",
      "/config.json": "http://127.0.0.1:8765",
    },
  },
  test: {
    testTimeout: 1000,
    environment: "node",
    // The hook tests launch processes, which is slow while other test files
    // are running, so they take their turn afterwards.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.{ts,tsx}"],
          exclude: ["tests/unit/hooks.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "processes",
          include: ["tests/unit/hooks.test.ts"],
          sequence: { groupOrder: 1 },
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", "shared/**/*.{ts,tsx}"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
