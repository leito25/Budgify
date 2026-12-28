// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "../../shared/api/client";
import { loadConfig } from "../../shared/auth/config";
import { serviceAddress, servicePath } from "../../shared/native/service-url";

const platform = vi.hoisted(() => ({ android: false }));
vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => platform.android,
}));

const SERVICE = "https://budgify.example.ng";

function inTheApp() {
  platform.android = true;
  vi.stubEnv("VITE_SERVICE_URL", `${SERVICE}/`);
}

function answering(body: unknown) {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response(JSON.stringify(body)),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  platform.android = false;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("service address", () => {
  it.each([
    undefined,
    "",
    "budgify.example.ng",
    "http://budgify.example.ng",
    "https://",
    "https://user:secret@budgify.example.ng",
    "https://budgify.example.ng/?a=1",
  ])("refuses %s", (value) => {
    expect(() => serviceAddress(value)).toThrow("service address");
  });

  it("drops a trailing slash", () => {
    expect(serviceAddress(`${SERVICE}///`)).toBe(SERVICE);
  });

  it("keeps web paths relative", () => {
    expect(servicePath("/api/loans")).toBe("/api/loans");
  });

  it("sends the app's API calls and settings to the hosted service", async () => {
    inTheApp();
    const fetch = answering({
      supabaseUrl: "https://test.supabase.invalid",
      supabasePublishableKey: "sb_publishable_test",
    });
    const client = new ApiClient({
      getToken: async () => "token",
      onSignedOut: () => undefined,
    });

    await client.request("GET", "/api/loans");
    await loadConfig();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${SERVICE}/api/loans`,
      `${SERVICE}/config.json`,
    ]);
  });
});
