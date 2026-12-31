import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { serviceAddress } from "./shared/native/service-url.ts";

/** The Android app's screens run edge to edge, inside the display's safe areas. */
const edgeToEdge = {
  name: "edge-to-edge",
  transformIndexHtml: (html: string) =>
    html.replace("initial-scale=1.0", "initial-scale=1.0, viewport-fit=cover"),
};

/** The Android build carries the hosted service's address; the web build doesn't. */
function androidOptions() {
  const address = serviceAddress(process.env.BUDGIFY_SERVICE_URL);
  return {
    define: {
      "import.meta.env.VITE_SERVICE_URL": JSON.stringify(address),
    },
    plugins: [react(), edgeToEdge],
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react()],
  ...(mode === "android" ? androidOptions() : {}),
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
}));
